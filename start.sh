#!/usr/bin/env bash
# Starts the backend (port 8000) and the frontend (port 5173). Press Ctrl+C to stop both.
cd "$(dirname "$0")"

[ -x backend/.venv/bin/python ] || { echo "Run  bash setup.sh  first."; exit 1; }
[ -d frontend/node_modules ]    || { echo "Run  bash setup.sh  first."; exit 1; }

(cd backend && .venv/bin/python -m uvicorn app.main:app --reload --port 8000) &
BACKEND_PID=$!
(cd frontend && npm run dev) &
FRONTEND_PID=$!

trap 'kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0' INT TERM
echo
echo "Website: http://localhost:5173"
echo "API check: http://localhost:8000/api/health"
wait
