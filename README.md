# EAGLE AI POST STUDIO

**EAGLE PATHWAY GLOBAL - Dream Big. We Guide You There.**
*Paste. Generate. Copy. Publish.*

Paste raw scholarship information, and the app writes a professional Telegram post (English or Amharic) using the Google Gemini API. You can edit it, copy it, save it, search your saved posts and track deadlines.

| Part | Technology |
|---|---|
| Website (`frontend/`) | React, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Sonner, Lucide, date-fns |
| Server (`backend/`) | Python, FastAPI, Uvicorn, Pydantic, HTTPX, Google Gemini (`google-genai`), Pytest |
| Database + login (`supabase/`) | Supabase PostgreSQL, Supabase Auth, Row Level Security |

---

## 1. How the pieces fit together

```
Browser (React) --login--> Supabase Auth
      |  sends the user's token
      v
FastAPI backend --> Supabase database (acting AS the signed-in user, so Row Level Security applies)
      |
      +--> Gemini API (the API key exists only in backend/.env)
```

* The **Gemini key never reaches the browser.** Only the backend reads it.
* Every backend request verifies the user's Supabase token, then talks to the database **with that same token**. Row Level Security in the database therefore guarantees that nobody can read or change another user's data, even if there were a bug in the Python code. No service-role key is used anywhere.
* The **countdown headlines** (`LESS THAN 8 DAYS LEFT!` etc.) are calculated in Python from real dates (`backend/app/services/deadlines.py`). Gemini is only told which headline to use.

---

## 2. Install the tools (once)

1. **Extract the ZIP** somewhere simple, for example `C:\Projects\eagle-ai-post-studio` (Windows) or `~/eagle-ai-post-studio`.
2. **Node.js** (LTS version 20 or newer): https://nodejs.org. Check with `node --version`.
3. **Python 3.10 or newer**: https://www.python.org/downloads/. On Windows, tick **"Add python.exe to PATH"** in the installer. Check with `python --version`.

---

## 3. Create a Supabase project

1. Go to https://supabase.com, sign in and click **New project**. Choose a name, a database password (save it somewhere) and a region near you.
2. Wait until the project is ready.
3. Open **Project Settings -> API** (in newer dashboards the keys may be under **API Keys**). Copy:
   * **Project URL** (looks like `https://abcdxyz.supabase.co`)
   * the **anon / publishable key** (the *public* one. Do **not** use the `service_role` / secret key anywhere in this project).
4. Open **Authentication -> URL Configuration** and set **Site URL** to `http://localhost:5173`. Under **Redirect URLs** add `http://localhost:5173/**` (needed so the password-reset e-mail link comes back to the app).
5. *(Optional, makes testing quicker)* **Authentication -> Providers -> Email**: turn off **Confirm email**. If you keep it on, new users must click the link in their confirmation e-mail before they can sign in.

## 4. Run the SQL migrations

1. In Supabase open **SQL Editor -> New query**.
2. Open the file `supabase/migrations/20260101000001_core_tables.sql` on your computer, copy **everything**, paste it into the editor and press **Run**. Wait for "Success".
3. Repeat with `20260101000002_content_tables.sql`.
4. Repeat with `20260101000003_search_view.sql`.

**The order matters** (1, then 2, then 3). Each file can safely be run again.

What they create: `profiles`, `user_settings`, `templates`, `opportunities`, `posts`, `generation_history` and a `post_search` view, with UUID keys, foreign keys, `created_at`/`updated_at` (kept current by triggers), indexes, and Row Level Security policies on every table (select / insert / update / delete: own rows only). A trigger creates a profile and default settings automatically when someone signs up.

## 5. Get a Gemini API key

1. Open https://aistudio.google.com/apikey and sign in with a Google account.
2. Click **Create API key** and copy it.
3. Keep it private. It goes only into `backend/.env`.

## 6. Configure the environment files

Run the setup script first (section 7). It creates `backend/.env` and `frontend/.env` from the examples. Then fill them in.

**`backend/.env`** (private)
```
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_ANON_KEY=your-anon-or-publishable-key
GEMINI_API_KEY=your-gemini-key
GEMINI_MODEL=gemini-2.5-flash
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

**`frontend/.env`** (public: everything starting with `VITE_` is visible in the browser)
```
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
```

`GEMINI_MODEL`: if Google retires a model name, replace it with a current one from https://ai.google.dev/gemini-api/docs/models.

## 7. Install and start

**Windows:** double-click `setup.bat` (once), fill in the two `.env` files, then double-click `start.bat`.

**macOS / Linux:**
```
bash setup.sh
# fill in backend/.env and frontend/.env
bash start.sh
```

**Manual commands** (if you prefer, in two terminals):
```
# Terminal 1 - backend
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows      (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env            # Windows      (macOS/Linux: cp .env.example .env)
python -m uvicorn app.main:app --reload --port 8000

# Terminal 2 - frontend
cd frontend
npm install
copy .env.example .env            # Windows      (macOS/Linux: cp .env.example .env)
npm run dev
```

Open **http://localhost:5173**, create an account and start. To check the backend setup, open **http://localhost:8000/api/health**: it should show `"supabase_configured": true` and `"gemini_configured": true`.

---

## 8. Using the app

* **Generate Post**: paste text. About 1.5 seconds after you stop typing, a post appears. (Reading the opportunity details takes one extra AI call the first time.) Use the **Generate** button any time. Edit the result, **Copy post**, or **Save post**.
* **Settings** (AI & App Settings): set your default structure, style, footer, hashtags, emoji rules, language and time zone **once**. They are applied to every generation.
* **Temporary instruction** (Generate page): applies to the current post only, is never saved, and never changes your defaults. Clear the box and the saved defaults apply again.
* **Templates**: reusable instruction sets; one can be the default. A template overrides the structure/style for posts that use it.
* **Saved Posts**: search (university, country, scholarship, program, title, text) plus filters (university, country, language, type, creation date) that all work together; sorting; pagination; open, edit, duplicate, regenerate, delete. Filters are kept in the page address.
* **Post History**: every generation with source, output, instructions, language, model and date.
* **Deadline Tracker**: upcoming / due today / expired, calculated from real dates.

### Accuracy rules built into the AI prompt
It must use only facts from your text, never invent benefits, dates, links or eligibility, preserve amounts/names/URLs exactly, flag missing information, and never claim an opportunity is verified. Still **always read a post before publishing**: AI can make mistakes.

### Time zones
* Exact moments are stored in UTC.
* Dates and countdowns use the time zone chosen in Settings (default `Africa/Addis_Ababa`).
* A **date-only** deadline stays open until the end of that day in your time zone. A deadline **with a time** is an exact moment.
* A deadline is never invented: if none is found, the headline is the neutral `NEW SCHOLARSHIP OPPORTUNITY!` and you can add the date by hand in "Opportunity details and deadline".

---

## 9. Run the tests

```
cd backend
python -m pytest -q
```
The tests cover countdown logic, time zones, prompt building (including "temporary instructions do not change saved defaults"), the search/filter query builder, the generation workflow with a fake database and fake Gemini, and that protected API routes reject missing tokens.

Frontend type-check and build:
```
cd frontend
npm run build
```

---

## 10. Troubleshooting

| Problem | Fix |
|---|---|
| `python` / `node` is not recognized | Reinstall and tick "Add to PATH", then open a **new** terminal. |
| Login page shows "Supabase is not configured" | Fill `frontend/.env`, then stop and restart the frontend (`.env` is only read at start). |
| "Cannot reach the server" in the app | The backend is not running. Start it, then open `http://localhost:8000/api/health`. |
| Error mentioning migrations / "database is not set up correctly" | Run all three SQL files, in order. |
| "The AI service is not configured" | `GEMINI_API_KEY` is empty in `backend/.env`. Restart the backend after editing. |
| "The AI service rejected the server's API key" | The key is wrong or disabled. Create a new one. |
| "AI usage limit was reached" (429) | The free Gemini quota is used up. Wait a minute or use another model name. |
| Model not found | Change `GEMINI_MODEL` to a current model name. |
| Password-reset link does not work | Add `http://localhost:5173/**` under Supabase Authentication -> URL Configuration. |
| Sign-up works but sign-in says "Email not confirmed" | Click the link in the confirmation e-mail, or turn off "Confirm email" in Supabase. |
| CORS error in the browser console | Put the exact website address in `CORS_ORIGINS` (backend) and restart. |
| Amharic letters look like boxes | Your browser needs an Ethiopic font. The app loads Noto Sans Ethiopic from Google Fonts, so check your internet connection. |
| `Port already in use` | Close the old terminal windows or stop the other program using port 8000 / 5173. |
| PowerShell blocks the venv activation | Use Command Prompt, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |

## 11. Security notes

* `.env` files are in `.gitignore`. Never commit or share them.
* Never put `GEMINI_API_KEY` or a Supabase `service_role` key in the frontend.
* Backend limits: source text 20,000 characters, temporary instruction 1,000, minimum 30 characters before the AI is called.
* The pasted source text is treated as data, not as instructions, in the AI prompt.

## 12. Project layout

```
backend/app/   api/ (routes)  core/ (config, auth)  schemas/ (Pydantic)  services/ (logic, Gemini)  database/ (Supabase client)
backend/tests/ pytest tests
frontend/src/  pages/ components/ layouts/ hooks/ services/ context/ types/ utils/
supabase/migrations/  3 SQL files (run in order)
```
#   P o s t G e n e r a t o r  
 