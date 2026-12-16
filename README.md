# VidyaSetu

VidyaSetu is an offline-first learning app and local school server for primary government schools (Classes 1–5). It is designed for shared Android devices, low-bandwidth connections, and classroom use.

## Features

- React 19, TypeScript, and Vite frontend with English (`EN`), Kannada (`ಕ`), and Hindi (`हि`) localization, Light/Dark mode, and 4-role `DEMO VIEW` switcher.
- Offline-first Node.js + Express + TypeScript + SQLite backend in `server/` with auto-migration and idempotent demo seeding (12 rural primary schools, 4 demo roles, Class 1–5 lessons, 16 verified open-access primary portals, and moderation queue).
- True offline-to-online batch sync (`POST /api/sync`) with local outbox queueing (`vidyasetu_sync_outbox_v1`) and idempotent `client_event_id` deduplication.
- Standalone `<20 KB` HTML5 QR Noticeboard routes (`GET /l/:slug`) and downloadable HTML activity sheets (`GET /api/lessons/:id/export-html`).
- Server-side Google Gemini AI proxy (`POST /api/ai/*`) using `@google/genai` with SQLite response caching (`ai_cache`) and graceful `503` offline/unconfigured fallback.
- Server-side Open Library & Gutendex search proxy (`GET /api/library/search`) with 24-hour SQLite caching.

## Requirements

- Node.js 22+ (tested on Node.js 24)
- npm

## Run Locally (Frontend + Backend)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy the server environment template and optionally add your `GEMINI_API_KEY`:
   ```bash
   cp server/.env.example server/.env
   ```
3. Start both the Express API server (`http://localhost:4000`) and Vite dev server (`http://localhost:5173`, proxying `/api` and `/l` to `:4000`):
   ```bash
   npm run dev:all
   ```
   Or run them separately:
   ```bash
   npm run dev:server
   npm run dev
   ```

## Validate, Test, and Build

```bash
npx tsc --noEmit
npm run build
npm run build:server
npm run test:server
```

- `npx tsc --noEmit` — type-checks the React + Vite frontend.
- `npm run build` — builds the production Vite bundle and PWA service worker into `dist/`.
- `npm run build:server` — compiles `server/src/` into `server/dist/`.
- `npm run test:server` — runs Vitest + Supertest integration tests (`server/tests/api.test.ts`) against an isolated temporary SQLite database.

## Production / Render Deployment (Single Web Service)

In production (`NODE_ENV=production`), the Express server serves both the REST API (`/api/*`, `/l/:slug`) and the built Vite SPA (`dist/`).

1. Create a new **Web Service** on [Render](https://render.com) connected to this repository.
2. Configure the build and start commands:
   - **Build Command:** `npm install && npm run build && npm run build:server`
   - **Start Command:** `npm start`
3. Set the following **Environment Variables** in Render:
   - `NODE_ENV=production`
   - `JWT_SECRET=<strong-random-secret>`
   - `DB_PATH=/var/data/vidyasetu.db` (attach a Render Persistent Disk mounted at `/var/data` to persist SQLite across deploys, or omit to use `./server/vidyasetu.db`)
   - `CLIENT_ORIGIN=https://<your-service>.onrender.com`
   - `GEMINI_API_KEY=<your-google-gemini-api-key>` *(optional — AI endpoints return a graceful `503` when unset)*
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
4. Verify deployment health at `GET https://<your-service>.onrender.com/api/health`.

## Demo Accounts

The `DEMO VIEW` switcher signs into seeded demo accounts via `POST /api/auth/demo-switch` (`HttpOnly; SameSite=Lax` JWT cookie):
- `demo_student` (Student)
- `demo_teacher` (Teacher)
- `demo_admin` (School Admin)
- `demo_officer` (Education Officer)

Default password for local login testing (`POST /api/auth/login`): `vidyasetu123`.
