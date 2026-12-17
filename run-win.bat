@echo off
chcp 65001 >nul
setlocal

set "ROOT_DIR=%~dp0"
set "BACKEND_DIR=%ROOT_DIR%backend"
set "VENV_DIR=%BACKEND_DIR%\.venv"
set "URL=http://127.0.0.1:8000"

cd /d "%BACKEND_DIR%"

if not exist "%VENV_DIR%\Scripts\python.exe" (
    echo Создаём виртуальное окружение .venv...
    python -m venv "%VENV_DIR%"
)

call "%VENV_DIR%\Scripts\activate.bat"

python -c "import fastapi" >nul 2>&1
if errorlevel 1 (
    echo Устанавливаем зависимости из requirements.txt...
    pip install -r requirements.txt
)

if not exist "%BACKEND_DIR%\.env" (
    echo ВНИМАНИЕ: файл backend\.env не найден. Создайте его из backend\.env.example перед запуском.
)

start "" cmd /c "timeout /t 2 /nobreak >nul & start "" %URL%"

echo Запускаем сервер DATE на %URL% ...
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
pause