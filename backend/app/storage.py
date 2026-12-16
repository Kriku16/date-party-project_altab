import json
import os
import urllib.parse
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import boto3
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
    inspect,
    text,
)
from sqlalchemy.orm import declarative_base, sessionmaker

from app.security import sanitize_hex_color, sanitize_url

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'events.db'}")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

DEFAULT_YANDEX_MAPS_URL = (
    "https://yandex.ru/maps/?text=Калининград%2C%20улица%20Станочная%2C%2012"
)
DEFAULT_MEDIA_URL = (
    "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=900&q=80"
)

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_VIDEO_BYTES = 25 * 1024 * 1024

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
ALLOWED_VIDEO_EXTS = {".mp4", ".webm", ".mov"}


class EventModel(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    date = Column(String(100), nullable=False)
    location = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    short_date_badge = Column(String(100), nullable=True)
    venue_name = Column(String(255), nullable=True)
    full_datetime = Column(String(255), nullable=True)
    address = Column(String(255), nullable=True)
    lat = Column(String(32), nullable=True)
    lon = Column(String(32), nullable=True)
    yandex_maps_url = Column(Text, nullable=True)
    accent_color = Column(String(20), default="#ff4d00")
    price_formatted = Column(String(255), nullable=True)
    teaser = Column(Text, nullable=True)
    paragraphs_json = Column(Text, nullable=True)
    is_past = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class RecapModel(Base):
    __tablename__ = "recaps"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    media_type = Column(String(20), nullable=False)  # photo | video
    url = Column(Text, nullable=False)
    caption = Column(Text, nullable=True)
    poster_url = Column(Text, nullable=True)
    duration_label = Column(String(50), nullable=True)
    featured = Column(Boolean, default=False)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class PartnerModel(Base):
    __tablename__ = "partners"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    url = Column(Text, nullable=False)
    logo_url = Column(Text, nullable=True)


class ContactModel(Base):
    __tablename__ = "contacts"

    id = Column(Integer, primary_key=True, index=True)
    label = Column(String(100), nullable=False)
    url = Column(Text, nullable=True)
    value = Column(Text, nullable=True)


class TicketModel(Base):
    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)
    guest_names_json = Column(Text, nullable=False)
    customer_email = Column(String(255), nullable=False)
    external_uuid = Column(String(100), nullable=False, unique=True)
    email_sent = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


_SQLITE_COLUMN_MIGRATIONS: Dict[str, Dict[str, str]] = {
    "events": {
        "short_date_badge": "VARCHAR(100)",
        "venue_name": "VARCHAR(255)",
        "full_datetime": "VARCHAR(255)",
        "address": "VARCHAR(255)",
        "lat": "VARCHAR(32)",
        "lon": "VARCHAR(32)",
        "yandex_maps_url": "TEXT",
        "accent_color": "VARCHAR(20) DEFAULT '#ff4d00'",
        "price_formatted": "VARCHAR(255)",
        "teaser": "TEXT",
        "paragraphs_json": "TEXT",
        "is_past": "BOOLEAN DEFAULT 0",
    },
    "recaps": {
        "caption": "TEXT",
        "poster_url": "TEXT",
        "duration_label": "VARCHAR(50)",
        "featured": "BOOLEAN DEFAULT 0",
        "event_id": "INTEGER REFERENCES events(id)",
    },
    "partners": {
        "logo_url": "TEXT",
    },
}


def _run_sqlite_migrations() -> None:
    if not DATABASE_URL.startswith("sqlite"):
        return
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    with engine.begin() as conn:
        for table_name, columns in _SQLITE_COLUMN_MIGRATIONS.items():
            if table_name not in existing_tables:
                continue
            existing_cols = {col["name"] for col in inspector.get_columns(table_name)}
            for col_name, col_ddl in columns.items():
                if col_name not in existing_cols:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}"))


def _parse_paragraphs_text(raw_text: Optional[str], fallback_description: str) -> List[str]:
    if not raw_text:
        return [fallback_description] if fallback_description else []
    normalized = raw_text.replace("\r\n", "\n").strip()
    if not normalized:
        return [fallback_description] if fallback_description else []
    blocks = [part.strip() for part in normalized.split("\n\n") if part.strip()]
    if len(blocks) == 1 and "\n" in blocks[0]:
        lines = [line.strip() for line in blocks[0].split("\n") if line.strip()]
        if len(lines) > 1:
            return lines
    return blocks if blocks else ([fallback_description] if fallback_description else [])


def _serialize_event(r: EventModel) -> Dict[str, Any]:
    address = r.address or r.location or ""
    paragraphs: List[str] = []
    if r.paragraphs_json:
        try:
            parsed = json.loads(r.paragraphs_json)
            if isinstance(parsed, list):
                paragraphs = [str(item).strip() for item in parsed if str(item).strip()]
        except (ValueError, TypeError):
            paragraphs = []
    if not paragraphs and r.description:
        paragraphs = _parse_paragraphs_text(r.description, r.description)

    fallback_maps = (
        f"https://yandex.ru/maps/?text={urllib.parse.quote_plus(address)}"
        if address
        else DEFAULT_YANDEX_MAPS_URL
    )
    maps_url = sanitize_url(
        r.yandex_maps_url, allow_relative_media=False, fallback=fallback_maps
    )

    return {
        "id": r.id,
        "title": r.title,
        "date": r.date,
        "location": r.location,
        "description": r.description,
        "short_date_badge": r.short_date_badge or r.date,
        "venue_name": r.venue_name or r.location,
        "full_datetime": r.full_datetime or r.date,
        "address": address,
        "lat": r.lat or "",
        "lon": r.lon or "",
        "yandex_maps_url": maps_url,
        "accent_color": sanitize_hex_color(r.accent_color, "#ff4d00"),
        "price_formatted": r.price_formatted or "",
        "teaser": r.teaser or r.description,
        "paragraphs": paragraphs,
        "is_past": bool(r.is_past),
    }


def _serialize_recap(r: RecapModel) -> Dict[str, Any]:
    safe_url = sanitize_url(r.url, allow_relative_media=True, fallback=DEFAULT_MEDIA_URL)
    safe_poster = sanitize_url(r.poster_url, allow_relative_media=True, fallback="")
    return {
        "id": r.id,
        "title": r.title,
        "type": r.media_type,
        "media_type": r.media_type,
        "url": safe_url,
        "caption": r.caption or r.title,
        "poster_url": safe_poster,
        "duration_label": r.duration_label or "",
        "featured": bool(r.featured),
        "event_id": r.event_id,
    }


def init_db_and_seed() -> None:
    Base.metadata.create_all(bind=engine)
    _run_sqlite_migrations()

    db = SessionLocal()
    try:
        if db.query(EventModel).count() == 0:
            p1 = [
                "DATE A MAGICAL NEW YEAR — предновогодняя сказка в клубе «Вагонка». Атмосфера волшебства, бар с коктейлями, подарки на входе и со сцены, насыщенная шоу-программа.",
                "Дресс-код: «после Хэллоуина» — яркий, карнавальный образ.",
                "Стоимость билетов волнами: первая пачка — 500 ₽, вторая — 600 ₽, третья — 700 ₽, четвёртая — 800 ₽. На входе — от 900 ₽.",
            ]
            p2 = [
                "DATE: HAPPY NEW YEAR — настоящая зимняя сказка. Живое выступление диджеев, интерактивные инсталляции и танцы до утра.",
                "Символ вечеринки — омела (традиция целоваться). Дресс-код: пышные платья для девушек, строгий стиль для парней.",
                "Предпродажа — 600 ₽ (включает закуску, напитки и интерактив). В день мероприятия — 800 ₽. Вход в 23:00.",
            ]
            db.add_all(
                [
                    EventModel(
                        title="DATE A MAGICAL NEW YEAR",
                        date="19 декабря 2026",
                        location="Калининград, ул. Станочная, 12 (клуб «Вагонка»)",
                        description="\n\n".join(p1),
                        short_date_badge="19 ДЕКАБРЯ / 22:00",
                        venue_name="Клуб «Вагонка»",
                        full_datetime="19 декабря 2026, 22:00",
                        address="Калининград, ул. Станочная, 12 (клуб «Вагонка»)",
                        lat="54.7063",
                        lon="20.5078",
                        yandex_maps_url=DEFAULT_YANDEX_MAPS_URL,
                        accent_color="#d90429",
                        price_formatted="Первая пачка 500 ₽ · Вторая 600 ₽ · Третья 700 ₽ · Четвёртая 800 ₽ · На входе от 900 ₽",
                        teaser="Атмосфера волшебства, предновогодняя сказка, бар с коктейлями, подарки на входе и со сцены, шоу-программа. Дресс-код: «после Хэллоуина».",
                        paragraphs_json=json.dumps(p1, ensure_ascii=False),
                        is_past=False,
                    ),
                    EventModel(
                        title="DATE: HAPPY NEW YEAR",
                        date="28 декабря 2026",
                        location="Калининград, ул. Станочная, 12 (клуб «Вагонка»)",
                        description="\n\n".join(p2),
                        short_date_badge="28 ДЕКАБРЯ / 23:00",
                        venue_name="Клуб «Вагонка»",
                        full_datetime="28 декабря 2026, вход в 23:00",
                        address="Калининград, ул. Станочная, 12 (клуб «Вагонка»)",
                        lat="54.7063",
                        lon="20.5078",
                        yandex_maps_url=DEFAULT_YANDEX_MAPS_URL,
                        accent_color="#0055ff",
                        price_formatted="Предпродажа 600 ₽ (закуска, напитки, интерактив) · В день мероприятия 800 ₽",
                        teaser="«Настоящая зимняя сказка»: живые диджеи, интерактивные инсталляции, танцы до утра. Символ вечеринки — омела. Дресс-код: пышные платья / строгий стиль.",
                        paragraphs_json=json.dumps(p2, ensure_ascii=False),
                        is_past=False,
                    ),
                ]
            )
            db.flush()

        first_event = db.query(EventModel).order_by(EventModel.id.asc()).first()
        first_event_id = first_event.id if first_event else None

        if db.query(RecapModel).count() == 0:
            db.add_all(
                [
                    RecapModel(
                        title="Рекап вечеринки DATE в клубе «Вагонка»",
                        media_type="video",
                        url="https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
                        caption="01 / Главный рекап ночи DATE в клубе «Вагонка»: свет, звук и танцпол",
                        poster_url="https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80",
                        duration_label="01:15",
                        featured=True,
                        event_id=first_event_id,
                    ),
                    RecapModel(
                        title="Коктейльный бар и гости вечера DATE",
                        media_type="photo",
                        url="https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=900&q=80",
                        caption="02 / Атмосфера и полный танцпол на вечере DATE в Калининграде",
                        poster_url="",
                        duration_label="",
                        featured=False,
                        event_id=first_event_id,
                    ),
                    RecapModel(
                        title="Сцена и подготовка шоу-программы",
                        media_type="photo",
                        url="https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=900&q=80",
                        caption="03 / Настройка звука и световой сцены в клубе «Вагонка»",
                        poster_url="",
                        duration_label="",
                        featured=False,
                        event_id=first_event_id,
                    ),
                    RecapModel(
                        title="Фрагменты ночного сета DATE",
                        media_type="video",
                        url="https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
                        caption="04 / Фрагменты ночного сета и интерактивов со сцены",
                        poster_url="https://images.unsplash.com/photo-1561070791-2526d30994b5?auto=format&fit=crop&w=900&q=80",
                        duration_label="00:50",
                        featured=False,
                        event_id=first_event_id,
                    ),
                ]
            )

        if db.query(PartnerModel).count() == 0:
            db.add_all(
                [
                    PartnerModel(
                        name="Клуб «Вагонка»",
                        url=DEFAULT_YANDEX_MAPS_URL,
                        logo_url="",
                    ),
                    PartnerModel(
                        name="Date Bar",
                        url="https://t.me/date_party",
                        logo_url="",
                    ),
                    PartnerModel(
                        name="Kaliningrad Sound",
                        url="https://vk.com/date_party",
                        logo_url="",
                    ),
                ]
            )

        if db.query(ContactModel).count() == 0:
            db.add_all(
                [
                    ContactModel(label="Telegram", url="https://t.me/date_party", value=None),
                    ContactModel(label="VK", url="https://vk.com/date_party", value=None),
                    ContactModel(
                        label="Билетный бот (@DatePartyTicket_Bot)",
                        url="https://t.me/DatePartyTicket_Bot",
                        value="@DatePartyTicket_Bot",
                    ),
                ]
            )

        db.commit()
    finally:
        db.close()


def _detect_media_kind_and_ext(
    file_bytes: bytes, filename: Optional[str], content_type: Optional[str]
) -> tuple[str, str]:
    ext = Path(filename or "").suffix.lower()
    ct = (content_type or "").lower().strip()

    # Проверка сигнатур файлов
    if file_bytes.startswith(b"\xff\xd8\xff"):
        return "image", ".jpg" if ext not in {".jpg", ".jpeg"} else ext
    if file_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image", ".png"
    if file_bytes.startswith(b"GIF87a") or file_bytes.startswith(b"GIF89a"):
        return "image", ".gif"
    if len(file_bytes) >= 12 and file_bytes[:4] == b"RIFF" and file_bytes[8:12] == b"WEBP":
        return "image", ".webp"
    if len(file_bytes) >= 8 and file_bytes[4:8] == b"ftyp":
        return "video", ".mp4" if ext not in ALLOWED_VIDEO_EXTS else ext
    if file_bytes.startswith(b"\x1a\x45\xdf\xa3"):
        return "video", ".webm"

    # Запасная проверка по расширению и content_type (исключая SVG/HTML)
    if ext in ALLOWED_IMAGE_EXTS and ct in {"image/jpeg", "image/png", "image/webp", "image/gif", ""}:
        return "image", ext
    if ext in ALLOWED_VIDEO_EXTS and ct in {"video/mp4", "video/webm", "video/quicktime", ""}:
        return "video", ext

    raise ValueError("Неподдерживаемый или небезопасный формат файла")


def upload_media_bytes(
    file_bytes: bytes, filename: Optional[str], content_type: Optional[str]
) -> str:
    """
    Проверяет размер и тип файла, загружает в Яндекс Object Storage (S3),
    если заданы YC_*, иначе сохраняет локально в app/uploads.
    """
    kind, ext = _detect_media_kind_and_ext(file_bytes, filename, content_type)
    max_bytes = MAX_VIDEO_BYTES if kind == "video" else MAX_IMAGE_BYTES
    if len(file_bytes) > max_bytes:
        limit_mb = max_bytes // (1024 * 1024)
        raise ValueError(f"Файл превышает допустимый размер ({limit_mb} МБ)")

    safe_content_type = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".gif": "image/gif",
        ".mp4": "video/mp4",
        ".webm": "video/webm",
        ".mov": "video/quicktime",
    }.get(ext, "application/octet-stream")

    object_key = f"media/{uuid.uuid4().hex}{ext}"

    bucket = os.getenv("YC_BUCKET_NAME")
    access_key = os.getenv("YC_ACCESS_KEY_ID")
    secret_key = os.getenv("YC_SECRET_ACCESS_KEY")
    endpoint_url = os.getenv("YC_S3_ENDPOINT", "https://storage.yandexcloud.net")
    region_name = os.getenv("YC_REGION", "ru-central1")

    if bucket and access_key and secret_key:
        s3 = boto3.client(
            "s3",
            endpoint_url=endpoint_url,
            region_name=region_name,
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
        )
        s3.put_object(
            Bucket=bucket,
            Key=object_key,
            Body=file_bytes,
            ContentType=safe_content_type,
        )
        return f"{endpoint_url.rstrip('/')}/{bucket}/{object_key}"

    local_name = f"{uuid.uuid4().hex}{ext}"
    local_path = UPLOAD_DIR / local_name
    local_path.write_bytes(file_bytes)
    return f"/uploads/{local_name}"


def list_events() -> List[Dict[str, Any]]:
    db = SessionLocal()
    try:
        rows = db.query(EventModel).order_by(EventModel.id.asc()).all()
        return [_serialize_event(r) for r in rows]
    finally:
        db.close()


def get_event(event_id: int) -> Optional[Dict[str, Any]]:
    db = SessionLocal()
    try:
        r = db.query(EventModel).filter(EventModel.id == event_id).first()
        if not r:
            return None
        return _serialize_event(r)
    finally:
        db.close()


def save_event(
    title: str,
    date: str,
    location: str,
    description: str,
    event_id: Optional[int] = None,
    short_date_badge: str = "",
    venue_name: str = "",
    full_datetime: str = "",
    address: str = "",
    lat: str = "",
    lon: str = "",
    yandex_maps_url: str = "",
    accent_color: str = "#ff4d00",
    price_formatted: str = "",
    teaser: str = "",
    paragraphs: str = "",
    is_past: bool = False,
) -> Optional[Dict[str, Any]]:
    db = SessionLocal()
    try:
        clean_title = title.strip()
        clean_date = date.strip()
        clean_location = location.strip()
        clean_description = description.strip()
        clean_paragraphs = _parse_paragraphs_text(paragraphs, clean_description)
        clean_address = address.strip() or clean_location
        clean_accent = sanitize_hex_color(accent_color, "#ff4d00")
        fallback_maps = (
            f"https://yandex.ru/maps/?text={urllib.parse.quote_plus(clean_address)}"
            if clean_address
            else DEFAULT_YANDEX_MAPS_URL
        )
        clean_maps_url = sanitize_url(
            yandex_maps_url, allow_relative_media=False, fallback=fallback_maps
        )

        if event_id:
            r = db.query(EventModel).filter(EventModel.id == event_id).first()
            if not r:
                return None
            r.title = clean_title
            r.date = clean_date
            r.location = clean_location
            r.description = clean_description
            r.short_date_badge = short_date_badge.strip() or None
            r.venue_name = venue_name.strip() or None
            r.full_datetime = full_datetime.strip() or None
            r.address = address.strip() or None
            r.lat = lat.strip() or None
            r.lon = lon.strip() or None
            r.yandex_maps_url = clean_maps_url
            r.accent_color = clean_accent
            r.price_formatted = price_formatted.strip() or None
            r.teaser = teaser.strip() or None
            r.paragraphs_json = json.dumps(clean_paragraphs, ensure_ascii=False)
            r.is_past = bool(is_past)
        else:
            r = EventModel(
                title=clean_title,
                date=clean_date,
                location=clean_location,
                description=clean_description,
                short_date_badge=short_date_badge.strip() or None,
                venue_name=venue_name.strip() or None,
                full_datetime=full_datetime.strip() or None,
                address=address.strip() or None,
                lat=lat.strip() or None,
                lon=lon.strip() or None,
                yandex_maps_url=clean_maps_url,
                accent_color=clean_accent,
                price_formatted=price_formatted.strip() or None,
                teaser=teaser.strip() or None,
                paragraphs_json=json.dumps(clean_paragraphs, ensure_ascii=False),
                is_past=bool(is_past),
            )
            db.add(r)

        db.commit()
        db.refresh(r)
        return _serialize_event(r)
    finally:
        db.close()


def list_recaps() -> List[Dict[str, Any]]:
    db = SessionLocal()
    try:
        rows = db.query(RecapModel).order_by(RecapModel.id.asc()).all()
        return [_serialize_recap(r) for r in rows]
    finally:
        db.close()


def add_recap(
    title: str,
    media_type: str,
    url: str,
    caption: str = "",
    poster_url: str = "",
    duration_label: str = "",
    featured: bool = False,
    event_id: Optional[int] = None,
) -> Dict[str, Any]:
    db = SessionLocal()
    try:
        clean_type = "video" if media_type == "video" else "photo"
        clean_title = title.strip()
        clean_url = sanitize_url(url, allow_relative_media=True, fallback="")
        if not clean_url:
            raise ValueError("Некорректный URL медиафайла")
        clean_poster = sanitize_url(poster_url, allow_relative_media=True, fallback="")
        clean_caption = caption.strip() or clean_title
        r = RecapModel(
            title=clean_title,
            media_type=clean_type,
            url=clean_url,
            caption=clean_caption,
            poster_url=clean_poster or None,
            duration_label=duration_label.strip() or None,
            featured=bool(featured),
            event_id=event_id,
        )
        db.add(r)
        db.commit()
        db.refresh(r)
        return _serialize_recap(r)
    finally:
        db.close()


def list_partners() -> List[Dict[str, Any]]:
    db = SessionLocal()
    try:
        rows = db.query(PartnerModel).order_by(PartnerModel.id.asc()).all()
        return [
            {
                "id": r.id,
                "name": r.name,
                "url": sanitize_url(r.url, allow_relative_media=False, fallback="#"),
                "logo_url": sanitize_url(r.logo_url, allow_relative_media=True, fallback=""),
            }
            for r in rows
        ]
    finally:
        db.close()


def add_partner(name: str, url: str, logo_url: str = "") -> Dict[str, Any]:
    db = SessionLocal()
    try:
        clean_url = sanitize_url(url, allow_relative_media=False, fallback="")
        if not clean_url:
            raise ValueError("Ссылка партнёра должна начинаться с http:// или https://")
        clean_logo = sanitize_url(logo_url, allow_relative_media=True, fallback="")
        r = PartnerModel(
            name=name.strip(),
            url=clean_url,
            logo_url=clean_logo or None,
        )
        db.add(r)
        db.commit()
        db.refresh(r)
        return {
            "id": r.id,
            "name": r.name,
            "url": r.url,
            "logo_url": r.logo_url or "",
        }
    finally:
        db.close()


def list_contacts() -> List[Dict[str, Any]]:
    db = SessionLocal()
    try:
        rows = db.query(ContactModel).order_by(ContactModel.id.asc()).all()
        result: List[Dict[str, Any]] = []
        for r in rows:
            item: Dict[str, Any] = {"id": r.id, "label": r.label}
            if r.url:
                safe_u = sanitize_url(r.url, allow_relative_media=False, fallback="")
                if safe_u:
                    item["url"] = safe_u
            if r.value:
                item["value"] = r.value
            result.append(item)
        return result
    finally:
        db.close()


def add_contact(label: str, value_or_url: str) -> Dict[str, Any]:
    db = SessionLocal()
    try:
        raw = value_or_url.strip()
        clean_label = label.strip()
        if raw.lower().startswith(("http://", "https://")):
            safe_u = sanitize_url(raw, allow_relative_media=False, fallback="")
            if not safe_u:
                raise ValueError("Некорректная ссылка")
            r = ContactModel(label=clean_label, url=safe_u, value=None)
            db.add(r)
            db.commit()
            db.refresh(r)
            return {"id": r.id, "label": r.label, "url": r.url}
        else:
            r = ContactModel(label=clean_label, url=None, value=raw)
            db.add(r)
            db.commit()
            db.refresh(r)
            return {"id": r.id, "label": r.label, "value": r.value}
    finally:
        db.close()


def save_ticket(
    event_id: int,
    names: List[str],
    email: str,
    external_uuid: str,
    email_sent: bool,
) -> None:
    db = SessionLocal()
    try:
        ticket = TicketModel(
            event_id=event_id,
            guest_names_json=json.dumps(names, ensure_ascii=False),
            customer_email=email.strip(),
            external_uuid=external_uuid,
            email_sent=email_sent,
        )
        db.add(ticket)
        db.commit()
    finally:
        db.close()


def count_tickets() -> int:
    db = SessionLocal()
    try:
        return db.query(TicketModel).count()
    finally:
        db.close()