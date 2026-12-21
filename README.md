# GridWatch GH – Backend API

REST API for **GridWatch GH**, a community power-outage log and backup planner for Ghanaian households, students and small businesses. Built with Node.js, Express and PostgreSQL.

- **Frontend repo:** https://github.com/acquaahj-dev/gridwatch-frontend
- **Frontend (GitHub Pages):** https://acquaahj-dev.github.io/gridwatch-frontend/
- **Backend (Render):** https://gridwatch-backend-1.onrender.com  (health check: `/api/health`)

> Render's free tier sleeps when idle, so the first request can take up to a minute.

## Project overview
People in Ghana lose power ("dumsor"), get low voltage, and spend heavily on fuel. GridWatch GH lets neighbours:
1. Register, set their city/neighbourhood and backup setup (inverter, solar, power bank, generator, none).
2. Post live power status reports (Power On / Outage / Low voltage) with duration, notes and an automatic timestamp, then search and filter by area, status, recency, keywords or verified-only.
3. Confirm each other's reports, read an area summary (counts, average outage length, and an hour-of-day pattern for planning), and browse/bookmark safety and energy-saving guides.
4. Let admins verify or remove spam reports, publish official advisories, and see platform metrics.

## Login details (seeded by `npm run db:init`)
| Role  | Email | Password |
|-------|-------|----------|
| User  | testuser@example.com | password123 |
| Admin | admin@gridwatch.gh | Admin@12345 |

(The admin email/password come from the `ADMIN_EMAIL` / `ADMIN_PASSWORD` environment variables. Anyone who registers through the app is always a normal user; the role cannot be set from the client.)
**Testing confirmations:** you can only confirm reports from the last 24 hours in your own city or suburb, and not your own. Log in as `testuser@example.com` and post a new report, then log in as the admin (both accounts are set to Accra) and click **Confirm** on it.

## Feature checklist
| # | Requirement | Status |
|---|-------------|--------|
| 1 | User registration and login (bcrypt hashes + JWT) | ✅ |
| 1 | Set city / suburb and backup setup | ✅ |
| 1 | Edit profile details (and change password) | ✅ |
| 2 | Post power status reports (area, status, duration/notes, timestamp) | ✅ |
| 2 | Edit and delete own reports | ✅ |
| 2 | Search and filter by area, status, recency (plus notes keyword, verified, mine) | ✅ |
| 3 | Confirm / un-confirm reports (one per user, not your own) | ✅ |
| 3 | Safety & energy-saving guides with category filter, search and bookmarks | ✅ |
| 3 | Summary of recent reports for a chosen area | ✅ |
| 4 | Admin-only actions enforced on the server (`requireAdmin`) | ✅ |
| 4 | Verify / remove false or spam reports | ✅ |
| 4 | Publish, edit and delete official advisories | ✅ |
| 4 | Metrics: total reports, active outage areas, registered users | ✅ |
| – | Deployed on Render + GitHub Pages | ❌ → change to ✅ once you have deployed |

## API reference
| Method & path | Access | Purpose |
|---|---|---|
| POST `/api/auth/register`, `/api/auth/login` | public | Create account / log in, returns JWT |
| GET `/api/auth/me` | user | Current user |
| PUT `/api/users/me`, `/api/users/me/password` | user | Edit profile / change password |
| GET `/api/reports?area=&status=&recency=1h\|6h\|24h\|7d&q=&verified=&mine=&limit=&offset=` | public | Feed with search + filters |
| GET `/api/reports/summary?area=&recency=` | public | Area summary + hour-of-day pattern |
| POST `/api/reports` · PUT/DELETE `/api/reports/:id` | user (owner; admin may delete any) | Create / edit / delete |
| POST `/api/reports/:id/confirm` | user | Toggle confirmation |
| GET `/api/tips?category=&q=&bookmarked=true` · POST `/api/tips/:id/bookmark` | public / user | Guides + bookmarks |
| POST/DELETE `/api/tips` | admin | Manage guides |
| GET `/api/advisories` | public | Official advisories |
| POST/PUT/DELETE `/api/advisories` | admin | Publish / edit / delete |
| GET `/api/admin/metrics`, `/api/admin/queue` · PATCH `/api/admin/reports/:id/verify` | admin | Metrics, moderation |

## Database
Tables: `users`, `reports`, `confirmations` (composite PK = one per user per report), `tips`, `bookmarks`, `advisories`. See `src/schema.sql`.

## Run locally
Requirements: Node 18+, PostgreSQL 13+.
```bash
git clone https://github.com/acquaahj-dev/gridwatch-backend.git
cd gridwatch-backend
npm install
createdb gridwatch                 # or create the database in pgAdmin
cp .env.example .env               # then edit DATABASE_URL and JWT_SECRET
npm run db:init                    # creates tables + seeds tips, demo users, sample reports
npm run dev                        # http://localhost:4000
```
Then run the frontend (see its README) and open it on `http://localhost:5500` (that origin is already allowed in `CORS_ORIGINS`).

## Deploy on Render
1. Push this repo to GitHub.
2. Render → **New → PostgreSQL** (free). Copy the *Internal Database URL*.
3. Render → **New → Web Service** → pick this repo. Build: `npm install`. Start: `npm run db:init && npm start`.
4. Environment variables: `DATABASE_URL` (from step 2), `DB_SSL=true`, `JWT_SECRET` (long random string), `CORS_ORIGINS=https://acquaahj-dev.github.io`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
5. Open `https://gridwatch-backend.onrender.com/api/health`; it should return `{"status":"ok"}`.
(`render.yaml` automates steps 2–4 if you prefer a Blueprint. Check Render's current free-tier limits for databases.)

## Security notes
Passwords hashed with bcrypt · JWT (7-day expiry) · parameterised SQL everywhere (no string-built queries) · role read from the signed token and checked server-side · CORS restricted to configured origins · Helmet headers · rate limit on auth routes · input length/enum validation · the frontend escapes all user text to prevent XSS.

## AI Accountability & Attribution Log
> **Fill the right-hand column and the reflection in your own words before submitting. It must reflect what you actually did.**

| AI tool | Used for | What I modified / verified myself |
|---|---|---|
| Claude (Anthropic) | Project structure, Express routes, PostgreSQL schema, JWT/role middleware, seed data | _e.g. read every route, ran each endpoint in Postman, changed X_ |
| Claude (Anthropic) | Frontend layout/CSS, vanilla-JS views, filter logic | _e.g. tested on my phone, adjusted colours, changed Y_ |
| Claude (Anthropic) | Debugging the multi-filter search query | _e.g. reproduced the bug, confirmed the fix with several filter combinations_ |

**Personal reflection (write 2–3 sentences yourself):** Two setup problems taught me how environments differ. A database connection failed with ECONNRESET until I set DB_SSL=true, because Render's hosted database requires encrypted connections, and my feed showed "Cannot reach the server" until I freed port 5500, because the backend's CORS setting only allows exact origins, port included.
