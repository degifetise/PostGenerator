#!/usr/bin/env bash
# One-time setup for macOS / Linux. Run:  bash setup.sh
set -e
cd "$(dirname "$0")"

echo "=== EAGLE AI POST STUDIO - setup ==="

command -v node >/dev/null 2>&1 || { echo "Node.js is not installed. Get it from https://nodejs.org (LTS) and run this again."; exit 1; }
PY=python3
command -v python3 >/dev/null 2>&1 || PY=python
command -v "$PY" >/dev/null 2>&1 || { echo "Python is not installed. Get it from https://www.python.org/downloads/ and run this again."; exit 1; }

echo "[1/4] Creating the Python virtual environment (backend/.venv)..."
"$PY" -m venv backend/.venv

echo "[2/4] Installing Python packages..."
backend/.venv/bin/python -m pip install --upgrade pip
backend/.venv/bin/python -m pip install -r backend/requirements.txt

echo "[3/4] Installing frontend packages (this can take a few minutes)..."
(cd frontend && npm install)

echo "[4/4] Creating .env files (existing ones are kept)..."
[ -f backend/.env ]  || cp backend/.env.example backend/.env
[ -f frontend/.env ] || cp frontend/.env.example frontend/.env

echo
echo "Setup finished. Now:"
echo "  1. Open backend/.env  and fill in SUPABASE_URL, SUPABASE_ANON_KEY, GEMINI_API_KEY"
echo "  2. Open frontend/.env and fill in VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY"
echo "  3. Run the 3 SQL files from supabase/migrations in the Supabase SQL Editor (see README.md)"
echo "  4. Start the app with:  bash start.sh"
