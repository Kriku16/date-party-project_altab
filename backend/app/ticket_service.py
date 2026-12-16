import io
import json
import logging
import os
import smtplib
import urllib.error
import urllib.request
import uuid
from email.message import EmailMessage
from typing import List, Optional

import qrcode

logger = logging.getLogger(__name__)


def _normalize_uuid(raw_value: str) -> str:
    """Проверяет, что внешний сервис вернул корректный UUID."""
    parsed = uuid.UUID(str(raw_value).strip())
    return str(parsed)


def fetch_ticket_uuid(
    names: List[str],
    event_id: Optional[int] = None,
    customer_email: Optional[str] = None,
) -> str:
    """
    Получает UUID билета от внешнего билетного сервиса (если задан TICKET_API_URL в .env),
    иначе генерирует локальный UUIDv4.
    """
    api_url = (os.getenv("TICKET_API_URL") or "").strip()
    api_key = (os.getenv("TICKET_API_KEY") or "").strip()
    fallback_local = (
        os.getenv("TICKET_API_FALLBACK_LOCAL", "true").strip().lower()
        in {"1", "true", "yes"}
    )

    try:
        timeout_sec = float((os.getenv("TICKET_API_TIMEOUT") or "8").strip())
    except ValueError:
        timeout_sec = 8.0

    # Автономный режим, пока в .env не прописан TICKET_API_URL
    if not api_url:
        return str(uuid.uuid4())

    # [ЗАМЕНИТЬ ПРИ НЕОБХОДИМОСТИ] Структура JSON-запроса под контракт вашего билетного API
    request_payload = {
        "event_id": event_id,
        "email": customer_email,
        "names": names,
        "guests_count": len(names),
    }

    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    if api_key:
        # [ЗАМЕНИТЬ ПРИ НЕОБХОДИМОСТИ] Если ваш сервис ждёт заголовок X-API-Key вместо Bearer:
        # headers["X-API-Key"] = api_key
        headers["Authorization"] = f"Bearer {api_key}"

    req = urllib.request.Request(
        url=api_url,
        data=json.dumps(request_payload, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            raw_body = resp.read().decode("utf-8")
            data = json.loads(raw_body) if raw_body else {}

            # [ЗАМЕНИТЬ ПРИ НЕОБХОДИМОСТИ] Имя поля с UUID в ответе внешнего сервиса
            raw_uuid = (
                data.get("uuid")
                or data.get("ticket_uuid")
                or (data.get("data") or {}).get("uuid")
            )
            if not raw_uuid:
                raise ValueError("Внешний сервис не вернул поле uuid")

            return _normalize_uuid(raw_uuid)

    except (urllib.error.URLError, TimeoutError, ValueError, json.JSONDecodeError) as exc:
        logger.warning("Ошибка обращения к внешнему билетному сервису (%s): %s", api_url, exc)
        if fallback_local:
            return str(uuid.uuid4())
        raise RuntimeError("Внешний билетный сервис временно недоступен") from exc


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
    # Настройки берутся из backend/.env (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM)
    smtp_host = (os.getenv("SMTP_HOST") or "").strip()
    smtp_user = (os.getenv("SMTP_USER") or "").strip()
    smtp_password = os.getenv("SMTP_PASSWORD") or ""
    smtp_from = (os.getenv("SMTP_FROM") or smtp_user).strip()
    use_ssl = (os.getenv("SMTP_USE_SSL") or "false").strip().lower() in {"1", "true", "yes"}

    try:
        smtp_port = int((os.getenv("SMTP_PORT") or ("465" if use_ssl else "587")).strip())
    except ValueError:
        smtp_port = 465 if use_ssl else 587

    if not smtp_host or not smtp_user or not smtp_password:
        return False

    safe_title = " ".join(event_title.splitlines()).strip()
    msg = EmailMessage()
    # [ЗАМЕНИТЬ ПРИ НЕОБХОДИМОСТИ] Тема и текст письма покупателю
    msg["Subject"] = f"Ваш билет на «{safe_title}»"
    msg["From"] = smtp_from
    msg["To"] = to_email
    msg.set_content(
        f"Спасибо за оформление билета на «{safe_title}»!\n"
        f"Код билета (UUID): {ticket_uuid}\n"
        f"Покажите прикреплённый QR-код на входе."
    )
    msg.add_attachment(qr_png, maintype="image", subtype="png", filename="ticket-qr.png")

    try:
        if use_ssl:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=10) as server:
                server.login(smtp_user, smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
                server.starttls()
                server.login(smtp_user, smtp_password)
                server.send_message(msg)
        return True
    except (smtplib.SMTPException, OSError) as exc:
        logger.warning("Не удалось отправить письмо с билетом на %s: %s", to_email, exc)
        return False