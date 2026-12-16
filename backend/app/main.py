import base64
import os
from contextlib import asynccontextmanager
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

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel, EmailStr, Field

from app.security import (
    COOKIE_NAME,
    COOKIE_SECURE,
    SESSION_TTL_SECONDS,
    SecurityHeadersMiddleware,
    generate_csrf_token,
    get_client_ip,
    is_authenticated,
    is_login_rate_limited,
    make_session_token,
    record_login_failure,
    reset_login_attempts,
    verify_admin_credentials,
    verify_csrf_token,
)
from app.storage import (
    BASE_DIR,
    MAX_VIDEO_BYTES,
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
from app.ticket_service import (
    fetch_ticket_uuid,
    generate_qr_png_bytes,
    send_ticket_email,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db_and_seed()
    yield


app = FastAPI(title="DATE — Event Company", lifespan=lifespan)
app.add_middleware(SecurityHeadersMiddleware)
app.mount("/static", StaticFiles(directory=str(BASE_DIR / "static")), name="static")
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")
templates = Jinja2Templates(directory=str(BASE_DIR / "templates"))

COMPANY_NAME = os.getenv("COMPANY_NAME", "DATE")


class TicketRequest(BaseModel):
    event_id: int = Field(gt=0)
    email: EmailStr
    names: List[str] = Field(min_length=1, max_length=20)


def _parse_bool_form(value: Optional[str]) -> bool:
    if value is None:
        return False
    return str(value).strip().lower() in {"1", "true", "on", "yes"}


def _require_admin_and_csrf(request: Request, csrf_token: str) -> None:
    if not is_authenticated(request):
        raise HTTPException(status_code=401, detail="Требуется вход в админку")
    if not verify_csrf_token(request, csrf_token):
        raise HTTPException(
            status_code=403,
            detail="Недействительный CSRF-токен. Обновите страницу админки и повторите действие.",
        )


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
    if event_id <= 0:
        raise HTTPException(status_code=404, detail="Мероприятие не найдено")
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

    cleaned_names = [name.strip()[:120] for name in payload.names if name.strip()]
    if not cleaned_names:
        raise HTTPException(status_code=400, detail="Укажите хотя бы одно имя гостя")

    try:
        ticket_uuid = fetch_ticket_uuid(
            names=cleaned_names,
            event_id=payload.event_id,
            customer_email=str(payload.email),
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    qr_png = generate_qr_png_bytes(ticket_uuid)
    qr_base64 = base64.b64encode(qr_png).decode("utf-8")
    email_sent = send_ticket_email(str(payload.email), event["title"], ticket_uuid, qr_png)

    save_ticket(
        event_id=payload.event_id,
        names=cleaned_names,
        email=str(payload.email),
        external_uuid=ticket_uuid,
        email_sent=email_sent,
    )

    return {
        "uuid": ticket_uuid,
        "qr_image_base64": f"data:image/png;base64,{qr_base64}",
        "email_sent": email_sent,
        "email": str(payload.email),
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
            "csrf_token": generate_csrf_token(request),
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
    client_ip = get_client_ip(request)
    if is_login_rate_limited(client_ip):
        return templates.TemplateResponse(
            "admin_login.html",
            {
                "request": request,
                "company_name": COMPANY_NAME,
                "error": "Слишком много попыток входа. Повторите через несколько минут.",
            },
            status_code=429,
        )

    if verify_admin_credentials(username, password):
        reset_login_attempts(client_ip)
        response = RedirectResponse(url="/admin", status_code=303)
        response.set_cookie(
            key=COOKIE_NAME,
            value=make_session_token(username),
            max_age=SESSION_TTL_SECONDS,
            path="/admin",
            httponly=True,
            samesite="lax",
            secure=COOKIE_SECURE,
        )
        return response

    record_login_failure(client_ip)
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
def admin_logout(request: Request, csrf_token: str = Form(...)):
    _require_admin_and_csrf(request, csrf_token)
    response = RedirectResponse(url="/admin", status_code=303)
    response.delete_cookie(COOKIE_NAME, path="/admin")
    return response


@app.post("/admin/events/save")
def admin_save_event(
    request: Request,
    csrf_token: str = Form(...),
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
    _require_admin_and_csrf(request, csrf_token)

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
        is_past=_parse_bool_form(is_past),
    )
    if event_id and not saved:
        raise HTTPException(status_code=404, detail="Мероприятие не найдено")

    return RedirectResponse(url="/admin", status_code=303)


@app.post("/admin/recaps/add")
async def admin_add_recap(
    request: Request,
    csrf_token: str = Form(...),
    title: str = Form(...),
    media_type: str = Form(...),
    url: str = Form(default=""),
    file: Optional[UploadFile] = File(default=None),
    caption: str = Form(default=""),
    poster_url: str = Form(default=""),
    duration_label: str = Form(default=""),
    featured: Optional[str] = Form(default=None),
):
    _require_admin_and_csrf(request, csrf_token)

    final_url = url.strip()
    if file and file.filename:
        content = await file.read(MAX_VIDEO_BYTES + 1)
        if content:
            try:
                final_url = upload_media_bytes(content, file.filename, file.content_type)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not final_url:
        raise HTTPException(status_code=400, detail="Укажите ссылку или выберите файл")

    try:
        add_recap(
            title=title,
            media_type=media_type,
            url=final_url,
            caption=caption,
            poster_url=poster_url,
            duration_label=duration_label,
            featured=_parse_bool_form(featured),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return RedirectResponse(url="/admin", status_code=303)


@app.post("/admin/partners/add")
def admin_add_partner(
    request: Request,
    csrf_token: str = Form(...),
    name: str = Form(...),
    url: str = Form(...),
    logo_url: str = Form(default=""),
):
    _require_admin_and_csrf(request, csrf_token)

    try:
        add_partner(name=name, url=url, logo_url=logo_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return RedirectResponse(url="/admin", status_code=303)


@app.post("/admin/contacts/add")
def admin_add_contact(
    request: Request,
    csrf_token: str = Form(...),
    label: str = Form(...),
    value_or_url: str = Form(...),
):
    _require_admin_and_csrf(request, csrf_token)

    try:
        add_contact(label=label, value_or_url=value_or_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return RedirectResponse(url="/admin", status_code=303)