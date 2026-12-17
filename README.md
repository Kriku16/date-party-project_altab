# DATE — Event Company

Веб-приложение на **FastAPI**, **Jinja2** и **SQLAlchemy** для афиши мероприятий, оформления билетов с QR-кодом, архива фото/видео рекапов, контактов и управления контентом через админку.

## Быстрый запуск

### macOS
1. Один раз в терминале из корня проекта выполните:
   `chmod +x run-mac.command`
2. Запустите двойным кликом **`run-mac.command`** (поднимет `.venv` в `backend/`, при необходимости установит зависимости, откроет `http://127.0.0.1:8000` и запустит сервер).

### Windows
1. Запустите двойным кликом **`run-win.bat`** (создаст `.venv` в `backend/`, поставит пакеты при их отсутствии, откроет `http://127.0.0.1:8000` и запустит `uvicorn`).

### Ручной запуск
1. Перейдите в `backend/` и активируйте виртуальное окружение (`.venv`).
2. Установите зависимости: `pip install -r requirements.txt`.
3. Запустите сервер: `uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`.

## Настройка окружения (`.env`)

Создайте `backend/.env` на основе `backend/.env.example` и заполните нужные поля:
- **Админка и сессии:** `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SECRET`, `ADMIN_SESSION_TTL`, `COOKIE_SECURE` (`false` для локального HTTP, `true` для продакшена по HTTPS).
- **Почта (SMTP):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USE_SSL`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`. Если не настроено, QR-код всё равно показывается на экране, а `email_sent` возвращается как `false`.
- **Внешний билетный API:** `TICKET_API_URL`, `TICKET_API_KEY`, `TICKET_API_TIMEOUT`, `TICKET_API_FALLBACK_LOCAL`. Без `TICKET_API_URL` генерируется локальный UUIDv4.
- **Хранилище медиа:** `YC_BUCKET_NAME`, `YC_ACCESS_KEY_ID`, `YC_SECRET_ACCESS_KEY`, `YC_S3_ENDPOINT`, `YC_REGION`. Если ключи не заданы, файлы сохраняются локально в `backend/app/uploads/`.

## Основные маршруты

- `/` — главная страница (hero-блок, афиша, архив «Как это было», контакты и партнёры).
- `/events/{event_id}` — страница мероприятия, карта и форма покупки билетов с QR-кодом.
- `/admin` — панель управления событиями, рекапами, партнёрами и контактами.
- `POST /api/tickets` — оформление билета, генерация PNG QR-кода и сохранение в БД.