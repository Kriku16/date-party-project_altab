# Важное к изменению и доработке

## Безопасность и прод-конфиг
- [ ] Сменить в `backend/.env` стандартные `ADMIN_USERNAME`, `ADMIN_PASSWORD` и задать случайный `ADMIN_SECRET` (минимум 32 символа).
- [ ] На проде по HTTPS включить `COOKIE_SECURE=true`.
- [ ] Проверить через `git status`, что `backend/.env`, база `*.db` и кэш `__pycache__` не закоммичены.

## Билеты, внешний API и SMTP
- [ ] Прописать реальные настройки `SMTP_*` в `backend/.env` и проверить отправку письма с вложением QR-кода.
- [ ] При подключении внешнего билетного сервиса задать `TICKET_API_URL` и `TICKET_API_KEY`, а при необходимости поправить формат запроса/заголовка и чтение UUID в `backend/app/ticket_service.py` (`fetch_ticket_uuid`).
- [ ] Решить, оставлять ли локальный fallback (`TICKET_API_FALLBACK_LOCAL=true`) при сбое внешнего API.

## Хранилище и контент
- [ ] Выбрать между локальной папкой `backend/app/uploads/` и Яндекс Object Storage (`YC_*`).
- [ ] Проверить стартовые данные в `backend/app/storage.py` (`init_db_and_seed`) и заменить тестовые события/рекапы/контакты/партнёров на актуальные.

## Вёрстка и запуск
- [ ] Проверить логотип в hero-блоке (`backend/app/templates/index.html` и `.editorial-hero__logo` в `backend/app/static/css/style.css`) на десктопе и мобильных экранах.
- [ ] Протестировать `run-mac.command` и `run-win.bat` с нуля.