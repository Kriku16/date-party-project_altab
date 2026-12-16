import base64
import hashlib
import hmac
import io
import os
import smtplib
import uuid
from contextlib import asynccontextmanager
from email.message import EmailMessage
from pathlib import Path as _Path
from typing import List, Optional

_env_file = _Path(__file__).resolve().parent.parent / ".env"
if _env_file.exists():
    for _line in _env_file.read_text(encoding="utf-8").splitlines():
        _line = _line.strip()
        if not _line or _line.startswith("#") or "=" not in _line:
            continue
        _k, _v = _line.split("=", 1)
        os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))

import qrcode
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel, EmailStr

from app.storage import (
    BASE_DIR,
    UPLOAD_DIR,
    add_contact,
    add_partner,
    add_recap,
    count_tickets,
    get_event,
    init_db_and_seed,
    list_contacts,
    list_events,
    list_partners,
    list_recaps,
    save_event,
    save_ticket,
    upload_media_bytes,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db_and_seed()
    yield


app = FastAPI(title="DATE — Event Company", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=str(BASE_DIR / "static")), name="static")
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")
templates = Jinja2Templates(directory=str(BASE_DIR / "templates"))

COMPANY_NAME = os.getenv("COMPANY_NAME", "DATE")

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "admin123")
ADMIN_SECRET = os.getenv("ADMIN_SECRET", "dev-secret-key-change-me")
COOKIE_NAME = "admin_session"


class TicketRequest(BaseModel):
    event_id: int
    email: EmailStr
    names: List[str]


def make_session_token(username: str) -> str:
    sig = hmac.new(
        ADMIN_SECRET.encode("utf-8"), username.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    return f"{username}:{sig}"


def is_authenticated(request: Request) -> bool:
    token = request.cookies.get(COOKIE_NAME)
    if not token or ":" not in token:
        return False
    username, sig = token.split(":", 1)
    expected_sig = hmac.new(
        ADMIN_SECRET.encode("utf-8"), username.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    return username == ADMIN_USERNAME and hmac.compare_digest(sig, expected_sig)


def fetch_ticket_uuid(names: List[str]) -> str:
    # TODO: заменить на реальный вызов внешнего сервиса (HTTP GET или gRPC) по ТЗ,
    # передав cleaned_names и получив подтверждённый UUID билета.
    _ = names
    return str(uuid.uuid4())


def generate_qr_png_bytes(data: str) -> bytes:
    qr = qrcode.QRCode(version=1, box_size=8, border=4)
    qr.add_data(data)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")

    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    return buffer.getvalue()


def send_ticket_email(
    to_email: str, event_title: str, ticket_uuid: str, qr_png: bytes
) -> bool:
    # TODO: при необходимости настроить шаблон письма и SMTP_* переменные в .env.
    smtp_host = os.getenv("SMTP_HOST")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER")
    smtp_password = os.getenv("SMTP_PASSWORD")
    smtp_from = os.getenv("SMTP_FROM") or smtp_user

    if not smtp_host or not smtp_user or not smtp_password:
        return False

    msg = EmailMessage()
    msg["Subject"] = f"Ваш билет на «{event_title}»"
    msg["From"] = smtp_from
    msg["To"] = to_email
    msg.set_content(
        f"Спасибо за оформление билета на «{event_title}»!\n"
        f"Код билета (UUID): {ticket_uuid}\n"
        f"QR-код прикреплен к письму."
    )
    msg.add_attachment(qr_png, maintype="image", subtype="png", filename="ticket-qr.png")

    with smtplib.SMTP(smtp_host, smtp_port) as server:
        server.starttls()
        server.login(smtp_user, smtp_password)
        server.send_message(msg)

    return True


@app.get("/", response_class=HTMLResponse)
def home(request: Request):
    return templates.TemplateResponse(
        "index.html",
        {
            "request": request,
            "company_name": COMPANY_NAME,
            "events": list_events(),
            "recaps": list_recaps(),
            "partners": list_partners(),
            "contacts": list_contacts(),
        },
    )


@app.get("/events/{event_id}", response_class=HTMLResponse)
def event_detail(request: Request, event_id: int):
    event = get_event(event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Мероприятие не найдено")

    return templates.TemplateResponse(
        "event.html",
        {
            "request": request,
            "company_name": COMPANY_NAME,
            "event": event,
        },
    )


@app.get("/event.html", response_class=HTMLResponse)
def event_detail_legacy(request: Request, id: int):
    return event_detail(request=request, event_id=id)


@app.post("/api/tickets")
def create_ticket(payload: TicketRequest):
    event = get_event(payload.event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Мероприятие не найдено")

    cleaned_names = [name.strip() for name in payload.names if name.strip()]
    if not cleaned_names:
        raise HTTPException(status_code=400, detail="Укажите хотя бы одно имя гостя")

    ticket_uuid = fetch_ticket_uuid(cleaned_names)
    qr_png = generate_qr_png_bytes(ticket_uuid)
    qr_base64 = base64.b64encode(qr_png).decode("utf-8")
    email_sent = send_ticket_email(payload.email, event["title"], ticket_uuid, qr_png)

    save_ticket(
        event_id=payload.event_id,
        names=cleaned_names,
        email=payload.email,
        external_uuid=ticket_uuid,
        email_sent=email_sent,
    )

    return {
        "uuid": ticket_uuid,
        "qr_image_base64": f"data:image/png;base64,{qr_base64}",
        "email_sent": email_sent,
        "email": payload.email,
        "names": cleaned_names,
    }


@app.get("/admin", response_class=HTMLResponse)
def admin_panel(request: Request, edit_id: Optional[int] = None):
    if not is_authenticated(request):
        return templates.TemplateResponse(
            "admin_login.html",
            {"request": request, "company_name": COMPANY_NAME, "error": None},
        )

    events = list_events()
    event_to_edit = (
        next((item for item in events if item["id"] == edit_id), None) if edit_id else None
    )

    return templates.TemplateResponse(
        "admin.html",
        {
            "request": request,
            "company_name": COMPANY_NAME,
            "events": events,
            "recaps": list_recaps(),
            "partners": list_partners(),
            "contacts": list_contacts(),
            "tickets_count": count_tickets(),
            "cloud_enabled": bool(
                os.getenv("YC_BUCKET_NAME")
                and os.getenv("YC_ACCESS_KEY_ID")
                and os.getenv("YC_SECRET_ACCESS_KEY")
            ),
            "event_to_edit": event_to_edit,
        },
    )


@app.post("/admin/login", response_class=HTMLResponse)
def admin_login(
    request: Request,
    username: str = Form(...),
    password: str = Form(...),
):
    if username == ADMIN_USERNAME and password == ADMIN_PASSWORD:
        response = RedirectResponse(url="/admin", status_code=303)
        response.set_cookie(
            key=COOKIE_NAME,
            value=make_session_token(username),
            httponly=True,
            samesite="lax",
        )
        return response

    return templates.TemplateResponse(
        "admin_login.html",
        {
            "request": request,
            "company_name": COMPANY_NAME,
            "error": "Неверный логин или пароль",
        },
        status_code=401,
    )


@app.post("/admin/logout")
def admin_logout():
    response = RedirectResponse(url="/admin", status_code=303)
    response.delete_cookie(COOKIE_NAME)
    return response


@app.post("/admin/events/save")
def admin_save_event(
    request: Request,
    event_id: Optional[int] = Form(default=None),
    title: str = Form(...),
    date: str = Form(...),
    location: str = Form(...),
    description: str = Form(...),
    short_date_badge: str = Form(default=""),
    venue_name: str = Form(default=""),
    full_datetime: str = Form(default=""),
    address: str = Form(default=""),
    lat: str = Form(default=""),
    lon: str = Form(default=""),
    yandex_maps_url: str = Form(default=""),
    accent_color: str = Form(default="#ff4d00"),
    price_formatted: str = Form(default=""),
    teaser: str = Form(default=""),
    paragraphs: str = Form(default=""),
    is_past: Optional[str] = Form(default=None),
):
    if not is_authenticated(request):
        raise HTTPException(status_code=401, detail="Требуется вход в админку")

    saved = save_event(
        title=title,
        date=date,
        location=location,
        description=description,
        event_id=event_id,
        short_date_badge=short_date_badge,
        venue_name=venue_name,
        full_datetime=full_datetime,
        address=address,
        lat=lat,
        lon=lon,
        yandex_maps_url=yandex_maps_url,
        accent_color=accent_color,
        price_formatted=price_formatted,
        teaser=teaser,
        paragraphs=paragraphs,
        is_past=bool(is_past),
    )
    if event_id and not saved:
        raise HTTPException(status_code=404, detail="Мероприятие не найдено")

    return RedirectResponse(url="/admin", status_code=303)


@app.post("/admin/recaps/add")
async def admin_add_recap(
    request: Request,
    title: str = Form(...),
    media_type: str = Form(...),
    url: str = Form(default=""),
    file: Optional[UploadFile] = File(default=None),
    caption: str = Form(default=""),
    poster_url: str = Form(default=""),
    duration_label: str = Form(default=""),
    featured: Optional[str] = Form(default=None),
):
    if not is_authenticated(request):
        raise HTTPException(status_code=401, detail="Требуется вход в админку")

    final_url = url.strip()
    if file and file.filename:
        content = await file.read()
        if content:
            final_url = upload_media_bytes(content, file.filename, file.content_type)

    if not final_url:
        raise HTTPException(status_code=400, detail="Укажите ссылку или выберите файл")

    add_recap(
        title=title,
        media_type=media_type,
        url=final_url,
        caption=caption,
        poster_url=poster_url,
        duration_label=duration_label,
        featured=bool(featured),
    )
    return RedirectResponse(url="/admin", status_code=303)


@app.post("/admin/partners/add")
def admin_add_partner(
    request: Request,
    name: str = Form(...),
    url: str = Form(...),
    logo_url: str = Form(default=""),
):
    if not is_authenticated(request):
        raise HTTPException(status_code=401, detail="Требуется вход в админку")

    add_partner(name=name, url=url, logo_url=logo_url)
    return RedirectResponse(url="/admin", status_code=303)


@app.post("/admin/contacts/add")
def admin_add_contact(
    request: Request,
    label: str = Form(...),
    value_or_url: str = Form(...),
):
    if not is_authenticated(request):
        raise HTTPException(status_code=401, detail="Требуется вход в админку")

    add_contact(label=label, value_or_url=value_or_url)
    return RedirectResponse(url="/admin", status_code=303)