# Eagle AI Post Studio

**Eagle Pathway Global** — *Dream Big. We Guide You There.*  
*Paste. Generate. Copy. Publish.*

Turn raw scholarship announcements into publication-ready Telegram posts in **English** or **Amharic** using the Google Gemini API. Edit, copy, save, filter, revisit generation history, and track deadlines from one workspace.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend (`frontend/`) | React, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Sonner, Lucide, date-fns |
| Backend (`backend/`) | Python, FastAPI, Uvicorn, Pydantic, HTTPX, Google GenAI (`google-genai`), Pytest |
| Auth & Database (`supabase/`) | Supabase PostgreSQL, Supabase Auth, Row Level Security (RLS) |

## Architecture

```text
Browser (React) ──sign in──> Supabase Auth
       │  Bearer JWT
       ▼
FastAPI backend ──acting as user──> Supabase PostgreSQL (RLS enforced)
       │
       └──server-side only──> Google Gemini API
```

- **Server-side AI credentials:** `GEMINI_API_KEY` lives only in `backend/.env` and is never exposed to the browser.
- **User-scoped database access:** Every protected route verifies the caller's Supabase JWT and queries Postgres with that token. RLS enforces per-user isolation without a `service_role` key.
- **Deterministic countdowns:** Urgency headlines (such as `LESS THAN 8 DAYS LEFT!`) are computed in Python (`backend/app/services/deadlines.py`) from parsed dates; Gemini receives the chosen headline rather than calculating dates itself.

## Prerequisites

- **Node.js** 20 LTS or newer (`node --version`)
- **Python** 3.10 or newer (`python --version`) — on Windows, enable **Add python.exe to PATH** during installation
- A [Supabase](https://supabase.com) project
- A [Google AI Studio](https://aistudio.google.com/apikey) API key

Extract the project to a path without spaces if possible (for example, `C:\Projects\eagle-ai-post-studio` or `~/eagle-ai-post-studio`).

## Setup

### 1. Configure Supabase

1. Create a project in Supabase and wait for provisioning to finish.
2. Open **Project Settings → API** (or **API Keys**) and copy the **Project URL** and **anon / publishable** key. Never use `service_role` / secret keys here.
3. Open **Authentication → URL Configuration**:
   - Set **Site URL** to `http://localhost:5173`.
   - Add `http://localhost:5173/**` under **Redirect URLs** for password-reset flows.
4. *(Optional)* Under **Authentication → Providers → Email**, disable **Confirm email** for faster local testing.

### 2. Apply SQL Migrations

Open **SQL Editor → New query** in Supabase and run these files **in order** (each script is safe to re-run):

1. `supabase/migrations/20260101000001_core_tables.sql`
2. `supabase/migrations/20260101000002_content_tables.sql`
3. `supabase/migrations/20260101000003_search_view.sql`
4. `supabase/migrations/20261208_discovery_inbox.sql`

These migrations create `profiles`, `user_settings`, `templates`, `opportunities`, `posts`, `generation_history`, the `post_search` view, and the per-user `discovered_opportunities` inbox—complete with UUID primary keys, foreign keys, indexes, per-user RLS policies, and an auth trigger that provisions a profile and default settings on sign-up.

### 3. Configure Environment Variables

Run the setup script first (or copy each `.env.example` to `.env`), then fill in the values.

**`backend/.env`** *(private)*

```env
SUPABASE_URL=[https://YOUR-PROJECT.supabase.co](https://YOUR-PROJECT.supabase.co)
SUPABASE_ANON_KEY=your-anon-or-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-private-service-role-key
GEMINI_API_KEY=your-gemini-key
GEMINI_MODEL=gemini-3.5-flash-lite
CRON_SECRET=a-long-random-secret
RESEND_API_KEY=your-resend-api-key
ADMIN_EMAIL=alerts@example.com
# Optional; use a sender verified in your Resend account.
RESEND_FROM_EMAIL=Eagle AI Post Studio <alerts@example.com>
CORS_ORIGINS=http://localhost:5173,[http://127.0.0.1:5173](http://127.0.0.1:5173)
```

Keep the service-role key, cron secret, and Resend key only in the backend environment. Add `BACKEND_URL` and `CRON_SECRET` as GitHub Actions repository secrets; the workflow calls the backend at 06:00, 12:00, and 18:00 East Africa Time. The authenticated frontend uses Supabase Realtime and requires no additional public key.

**`frontend/.env`** *(public — `VITE_*` variables are bundled into browser code)*

```env
VITE_SUPABASE_URL=[https://YOUR-PROJECT.supabase.co](https://YOUR-PROJECT.supabase.co)
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
VITE_API_URL=http://localhost:8000/api
```

> If you omit `VITE_API_URL`, the frontend defaults to `/api`. If you set it explicitly, include the `/api` suffix. Check [Gemini models](https://ai.google.dev/gemini-api/docs/models) whenever Google retires a model ID.

### 4. Install and Run

**Scripts**

```bash
# Windows: double-click setup.bat once, edit both .env files, then double-click start.bat

# macOS / Linux
bash setup.sh
# edit backend/.env and frontend/.env
bash start.sh
```

**Manual (two terminals)**

```bash
# Terminal 1 — Backend
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env          # macOS/Linux: cp .env.example .env
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```bash
# Terminal 2 — Frontend
cd frontend
npm install
copy .env.example .env          # macOS/Linux: cp .env.example .env
npm run dev
```

Open `http://localhost:5173` and create an account. Verify backend configuration at `http://localhost:8000/api/health`—both `"supabase_configured"` and `"gemini_configured"` should be `true`.

## Features & Behavior

- **Generate Post:** Paste raw text; generation triggers ~1.5 seconds after you stop typing (extracting opportunity metadata uses an extra call on first pass), or click **Generate** manually. Edit, copy, or save the output.
- **AI & App Settings:** Define default structure, style, footer, hashtags, emoji rules, language, and time zone once.
- **Temporary Instruction:** Per-draft override on the Generate page. Never persisted and never alters saved defaults.
- **Templates:** Reusable instruction presets (with an optional default) that override base structure and style.
- **Saved Posts:** Combined search (university, country, scholarship, program, title, body) and filters (university, country, language, type, creation date), sorting, pagination, edit, duplicate, regenerate, and delete. Filter state syncs to the URL.
- **Post History:** Audit log of source text, generated output, instructions, language, model, and timestamp.
- **Deadline Tracker:** Groups items into *upcoming*, *due today*, and *expired* from real dates.

### Prompt Grounding & Time Zones

- Prompts restrict output to facts present in the pasted source: no fabricated benefits, dates, links, eligibility, or verification claims. Review drafts before publishing.
- Exact timestamps are stored in UTC; display dates and countdowns use the time zone in Settings (default: `Africa/Addis_Ababa`).
- Date-only deadlines stay open through the end of that day in the configured time zone; deadlines with a time target that exact instant.
- When no deadline is detected, the headline falls back to `NEW SCHOLARSHIP OPPORTUNITY!`, and you can enter a date manually in **Opportunity details and deadline**.

## Testing & Build

```bash
# Backend unit & integration tests (fake DB + fake Gemini)
cd backend
python -m pytest -q
```

Covers countdown logic, time zones, prompt assembly (including isolation of temporary instructions), search/filter query building, generation flow, and auth rejection on protected routes.

```bash
# Frontend type-check & production bundle
cd frontend
npm run build
```

## Security

- `.env` files are gitignored—never commit or share them.
- Keep `GEMINI_API_KEY` out of `frontend/.env`, and never use a Supabase `service_role` key in this app.
- Backend guards enforce a 30-character minimum and 20,000-character maximum on source text, plus a 1,000-character cap on temporary instructions.
- Pasted text is delimited as untrusted data rather than system instructions.

## Troubleshooting

| Symptom | Resolution |
| --- | --- |
| `python` or `node` not recognized | Reinstall with `PATH` enabled, then open a new terminal. |
| `"Supabase is not configured"` | Fill `frontend/.env` and restart Vite (`.env` loads at startup). |
| `"Cannot reach the server"` | Start Uvicorn and check `http://localhost:8000/api/health`. |
| `404 Not Found` on Dashboard | Ensure `VITE_API_URL` ends with `/api` (restart Vite) and all 3 migrations have run. |
| Migration / schema error | Run migrations `1`, `2`, and `3` in order in Supabase SQL Editor. |
| `"The AI service is not configured"` | Set `GEMINI_API_KEY` in `backend/.env` and restart Uvicorn. |
| API key rejected | Verify the key is active and enabled in Google AI Studio. |
| `429` quota error | Wait briefly for rate limits to reset or switch `GEMINI_MODEL`. |
| `502` / model `NOT_FOUND` | Update `GEMINI_MODEL` in `backend/.env` to a current model and restart Uvicorn. |
| Password-reset link fails | Add `http://localhost:5173/**` under Supabase **Authentication → URL Configuration**. |
| `"Email not confirmed"` on sign-in | Open the confirmation email or turn off **Confirm email** in Supabase. |
| Browser CORS error | Add the exact frontend origin to `CORS_ORIGINS` in `backend/.env` and restart Uvicorn. |
| Amharic renders as boxes | Check internet access so *Noto Sans Ethiopic* loads from Google Fonts, or install an Ethiopic font. |
| Port `8000` or `5173` already in use | Stop existing Uvicorn/Vite processes (omit `--reload` on Windows if reloader workers linger). |
| PowerShell blocks venv activation | Use Command Prompt, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |

## Project Structure

```text
backend/
  app/
    api/          # FastAPI route handlers
    core/         # Configuration & JWT verification
    database/     # User-scoped Supabase client
    schemas/      # Pydantic request/response models
    services/     # Prompt builder, deadlines, Gemini client
  tests/          # Pytest suite
frontend/
  src/            # pages, components, layouts, hooks, services, context, types, utils
supabase/
  migrations/     # 3 ordered SQL migration files
```
