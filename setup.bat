@echo off
rem One-time setup for Windows. Double-click this file.
cd /d "%~dp0"
echo === EAGLE AI POST STUDIO - setup ===

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
set PY=python
where python >nul 2>nul
if errorlevel 1 (
  where py >nul 2>nul
  if errorlevel 1 (
    echo Python is not installed. Get it from https://www.python.org/downloads/ ^(tick "Add python.exe to PATH"^).
    pause
    exit /b 1
  )
  set PY=py
)

echo [1/4] Creating the Python virtual environment...
%PY% -m venv backend\.venv
if errorlevel 1 goto fail

echo [2/4] Installing Python packages...
backend\.venv\Scripts\python.exe -m pip install --upgrade pip
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
if errorlevel 1 goto fail

echo [3/4] Installing frontend packages (this can take a few minutes)...
pushd frontend
call npm install
if errorlevel 1 (
  popd
  goto fail
)
popd

echo [4/4] Creating .env files (existing ones are kept)...
if not exist backend\.env copy backend\.env.example backend\.env >nul
if not exist frontend\.env copy frontend\.env.example frontend\.env >nul

echo.
echo Setup finished. Now:
echo   1. Open backend\.env  and fill in SUPABASE_URL, SUPABASE_ANON_KEY, GEMINI_API_KEY
echo   2. Open frontend\.env and fill in VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
echo   3. Run the 3 SQL files from supabase\migrations in the Supabase SQL Editor (see README.md)
echo   4. Double-click start.bat
pause
exit /b 0

:fail
echo.
echo Setup failed. Read the message above, then see the Troubleshooting section of README.md.
pause
exit /b 1
