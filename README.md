# HookLab — Compliant Reel Hook Research & Skip-Rate Workspace

> **"The compliant hook lab for agencies and pro creators: find the patterns, test them, prove they worked."**

Built with Next.js 15, TypeScript, Tailwind CSS, Drizzle ORM (PostgreSQL + embedded PGlite fallback), FFmpeg (`ffmpeg-static`), Tesseract OCR (`tesseract.js`), and ExcelJS.

## Core Capabilities

1. **Prove (`reels_skip_rate` Moat)**
   - Connects own Business/Creator accounts via Instagram Login / Graph API (or local Sandbox Mode).
   - Pulls own Reels metrics (`views`, `reach`, `saves`, `shares`, `ig_reels_avg_watch_time`, `reels_skip_rate`) and explicitly handles `null` skip rate on low-reach Reels.
   - Aggregates **3-second hold rate & skip rate by Hook Pattern** and language (`Hinglish`, `Hindi`, `English`) against account baseline, with live inline re-tagging.

2. **Analyze (Upload & Pasted Permalink Lab)**
   - **Clip Upload**: Extracts 0–5s mono audio (`16kHz` WAV) and 3 opening keyframes inside an isolated `os.tmpdir()` scratch directory using `ffmpeg-static`, runs local Tesseract OCR (`eng+hin` / `eng`) + optional `gpt-4o-mini-transcribe` / Gemini Flash, and **immediately deletes raw video** in a `finally` block (`rawVideoPurged: true`).
   - **Pasted Permalink**: First-class workflow for Reels whose `media_url` is omitted by Meta (July 2026 licensed-audio / downloads-off rules), storing official permalink, attribution, metrics, and derived hook JSON.

3. **Research (Competitor Watchlists & Discovery Guardrails)**
   - Tracks Business/Creator competitor handles via Meta Business Discovery, computes **Outlier Score** against each creator's median views (or likes fallback), blocks Personal accounts explicitly (Basic Display API shut down Dec 4, 2024), and tracks the 30 unique hashtags / 7-day rolling API limit.

4. **Agency Workflow & Compliance**
   - Multi-client workspaces (`Verve Wellness India`, `Kalaakar Creator Lab`, `ScaleStack B2B`), team seats (`agency_admin`, `strategist`, `client_reviewer`), approval statuses, white-label UTF-8 BOM CSV + multi-sheet `.xlsx` Excel exports, and GDPR / India DPDP cascade deletion upon account disconnect.

## Local Quickstart

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- **Zero-config local database**: Uses embedded PostgreSQL (`@electric-sql/pglite`) persisted under `./data/pglite` and seeds sample India/Hinglish and Global B2B agency workspaces automatically on first request.
- **Hosted PostgreSQL**: Set `DATABASE_URL=postgresql://...` in `.env` and run `npm run db:push`.
- **Optional Cloud AI & Meta OAuth**: Configure `OPENAI_API_KEY`, `GEMINI_API_KEY`, `META_APP_ID`, `META_APP_SECRET` in `.env` (or provide AI keys per browser session under **Agency & Compliance**).

## Phase 1: Running the FastAPI Worker (`/worker`) Alongside Next.js

The `/worker` service is managed with [`uv`](https://docs.astral.sh/uv/) (Python 3.11+) and provides media/AI endpoints.

1. **Install worker dependencies:**
   ```bash
   uv sync --directory worker
   ```
2. **Start both services (one command each, in separate terminals):**
   - **Next.js web app:**
     ```bash
     npm run dev
     ```
   - **FastAPI worker (`http://localhost:8000`):**
     ```bash
     uv run --directory worker uvicorn app.main:app --reload --port 8000
     ```
3. **Run worker tests and linter:**
   ```bash
   uv run --directory worker pytest
   uv run --directory worker ruff check .
   ```

> **Security note:** The `/health` endpoint currently returns `ffmpeg_on_path` and `database_configured` for local dev diagnostics. **Remove or protect those fields before any public deployment.**

### Installing FFmpeg on Windows (for Phase 2 media extraction)

`ffmpeg` must be available on your system `PATH` for the Python worker:

```powershell
winget install Gyan.FFmpeg
```

Close and reopen your terminal, then verify:

```powershell
ffmpeg -version
```

### Pointing `DATABASE_URL` at a Free Neon or Supabase Dev Project

SQL migrations for the Phase 1 schema live in [`db/migrations/001_initial_schema.sql`](db/migrations/001_initial_schema.sql) (see [`docs/er-diagram.md`](docs/er-diagram.md)).

1. Create a free dev project on **Neon** or **Supabase**.
2. Copy the PostgreSQL connection string (with `?sslmode=require` for Neon/Supabase).
3. Copy `.env.example` to `.env` (never commit `.env`) and set:
   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require
   ```
4. Apply [`db/migrations/001_initial_schema.sql`](db/migrations/001_initial_schema.sql) manually via your DB SQL editor or `psql` only when you are ready.
