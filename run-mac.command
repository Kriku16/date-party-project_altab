#!/bin/bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
VENV_DIR="$BACKEND_DIR/.venv"
URL="http://127.0.0.1:8000"

cd "$BACKEND_DIR"

if [ ! -d "$VENV_DIR" ]; then
  echo "Создаём виртуальное окружение .venv..."
  python3 -m venv "$VENV_DIR"
fi

source "$VENV_DIR/bin/activate"

if ! python -c "import fastapi" >/dev/null 2>&1; then
  echo "Устанавливаем зависимости из requirements.txt..."
  pip install -r requirements.txt
fi

if [ ! -f "$BACKEND_DIR/.env" ]; then
  echo "ВНИМАНИЕ: файл backend/.env не найден. Создайте его из backend/.env.example перед запуском."
fi

(
  sleep 2
  open "$URL" >/dev/null 2>&1 || true
) &

echo "Запускаем сервер DATE на $URL ..."
exec uvicorn app.main:app --reload --host 127.0.0.1 --port 8000