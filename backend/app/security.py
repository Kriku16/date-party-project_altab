import base64
import hashlib
import hmac
import os
import re
import secrets
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Optional
from urllib.parse import urlparse

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
SAFE_URL_RE = re.compile(r"^/(?:uploads|static)/[a-zA-Z0-9_./-]+$")

# Учётные данные и секрет берутся из .env (см. backend/.env.example)
ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")
_ENV_SECRET = os.getenv("ADMIN_SECRET", "")
ADMIN_SECRET = (
    _ENV_SECRET
    if _ENV_SECRET and _ENV_SECRET != "change-me-in-production-to-random-secret"
    else secrets.token_urlsafe(32)
)

SESSION_TTL_SECONDS = int(os.getenv("ADMIN_SESSION_TTL", str(60 * 60 * 12)))
COOKIE_NAME = "admin_session"
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").strip().lower() in {"1", "true", "yes"}

# Rate-limiter для /admin/login: макс. 8 неудачных попыток за 5 минут с одного IP
_LOGIN_WINDOW_SEC = 300
_LOGIN_MAX_ATTEMPTS = 8
_login_attempts: Dict[str, Deque[float]] = defaultdict(deque)


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip
    return request.client.host if request.client else "unknown"


def is_login_rate_limited(client_ip: str) -> bool:
    now = time.monotonic()
    q = _login_attempts[client_ip]
    while q and now - q[0] > _LOGIN_WINDOW_SEC:
        q.popleft()
    return len(q) >= _LOGIN_MAX_ATTEMPTS


def record_login_failure(client_ip: str) -> None:
    now = time.monotonic()
    q = _login_attempts[client_ip]
    while q and now - q[0] > _LOGIN_WINDOW_SEC:
        q.popleft()
    q.append(now)


def reset_login_attempts(client_ip: str) -> None:
    _login_attempts.pop(client_ip, None)


def verify_admin_credentials(username: str, password: str) -> bool:
    if not ADMIN_PASSWORD:
        return False
    u_digest = hashlib.sha256(username.encode("utf-8")).digest()
    expected_u_digest = hashlib.sha256(ADMIN_USERNAME.encode("utf-8")).digest()
    p_digest = hashlib.sha256(password.encode("utf-8")).digest()
    expected_p_digest = hashlib.sha256(ADMIN_PASSWORD.encode("utf-8")).digest()

    return hmac.compare_digest(u_digest, expected_u_digest) and hmac.compare_digest(
        p_digest, expected_p_digest
    )


def _sign_value(value: str) -> str:
    return hmac.new(
        ADMIN_SECRET.encode("utf-8"), value.encode("utf-8"), hashlib.sha256
    ).hexdigest()


def make_session_token(username: str) -> str:
    exp = int(time.time()) + SESSION_TTL_SECONDS
    nonce = secrets.token_hex(8)
    raw = f"{username}:{exp}:{nonce}".encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = _sign_value(payload_b64)
    return f"{payload_b64}.{sig}"


def is_authenticated(request: Request) -> bool:
    token = request.cookies.get(COOKIE_NAME)
    if not token or "." not in token:
        return False
    payload_b64, sig = token.split(".", 1)
    expected_sig = _sign_value(payload_b64)
    if not hmac.compare_digest(sig, expected_sig):
        return False

    padded = payload_b64 + "=" * (-len(payload_b64) % 4)
    try:
        decoded = base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")
        parts = decoded.split(":")
        if len(parts) < 2:
            return False
        username, exp_str = parts[0], parts[1]
        exp = int(exp_str)
    except (ValueError, UnicodeDecodeError):
        return False

    if time.time() > exp:
        return False

    return hmac.compare_digest(username, ADMIN_USERNAME)


def generate_csrf_token(request: Request) -> str:
    """Генерирует CSRF-токен, привязанный к текущей cookie сессии."""
    session_cookie = request.cookies.get(COOKIE_NAME, "")
    if not session_cookie:
        return ""
    return _sign_value(f"csrf:{session_cookie}")


def verify_csrf_token(request: Request, submitted_token: Optional[str]) -> bool:
    """Проверяет CSRF-токен из формы админки."""
    if not submitted_token:
        return False
    expected = generate_csrf_token(request)
    if not expected:
        return False
    return hmac.compare_digest(submitted_token.strip(), expected)


def sanitize_hex_color(value: Optional[str], fallback: str = "#ff4d00") -> str:
    clean = (value or "").strip()
    return clean if HEX_COLOR_RE.match(clean) else fallback


def sanitize_url(
    value: Optional[str],
    *,
    allow_relative_media: bool = True,
    fallback: str = "",
) -> str:
    raw = (value or "").strip()
    if not raw:
        return fallback

    if allow_relative_media and SAFE_URL_RE.match(raw):
        return raw

    parsed = urlparse(raw)
    if parsed.scheme in {"http", "https"} and parsed.netloc:
        return raw

    return fallback


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response