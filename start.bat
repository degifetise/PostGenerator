@echo off
rem Starts the backend and the frontend, each in its own window. Close the windows to stop.
cd /d "%~dp0"

if not exist backend\.venv\Scripts\python.exe (
  echo Run setup.bat first.
  pause
  exit /b 1
)
if not exist frontend\node_modules (
  echo Run setup.bat first.
  pause
  exit /b 1
)

start "Eagle backend (port 8000)" cmd /k "cd /d %~dp0backend && .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
start "Eagle frontend (port 5173)" cmd /k "cd /d %~dp0frontend && npm run dev"

echo Starting... open http://localhost:5173 in your browser in a few seconds.
timeout /t 6 >nul
start http://localhost:5173
