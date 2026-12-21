# Defence notes (private study sheet, not required for submission)

## 30-second pitch
GridWatch GH is a crowd-sourced outage log. Users post power status for their area, neighbours confirm it, and the app summarises recent reports and the hours when problems usually start so people can plan study, work and backup power. Admins moderate and publish official advisories.

## Architecture in one breath
Static frontend (HTML/CSS/vanilla JS on GitHub Pages) → `fetch` with a JWT in the `Authorization` header → Express API on Render → PostgreSQL. Cross-origin, so we use bearer tokens (not cookies) and a CORS allow-list.

## Where each mark lives
| Area | Backend | Frontend |
|---|---|---|
| 1 Accounts | `routes/auth.js`, `routes/users.js` | `app.js` (auth dialog, profile) |
| 2 Feed | `routes/reports.js` (GET `/`, POST, PUT, DELETE) | `feed.js`, `ui.js#reportCard` |
| 3 Community | `reports.js` (confirm, summary), `routes/tips.js` | `feed.js` (summary), `tips.js` |
| 4 Admin | `middleware/auth.js#requireAdmin`, `routes/admin.js`, `routes/advisories.js` | `admin.js`, `tips.js` (advisories) |

## Likely questions
- **How is login secured?** bcrypt hashes (cost 10), never stored plain. Login returns a JWT signed with `JWT_SECRET`, expiring in 7 days. Same error for wrong email or wrong password.
- **Can a user make themselves admin?** No. Register ignores any `role` in the body; the role is in the signed token, and `requireAdmin` checks it on every admin route. Hiding the Admin tab in the UI is only cosmetic.
- **SQL injection?** Every query uses `$1, $2…` parameters. The filter builder in `reports.js` only ever appends fixed SQL fragments and pushes user values into the params array.
- **XSS?** All user text goes through `GW.esc()` before `innerHTML`.
- **Why a composite primary key on `confirmations`?** The database itself guarantees one confirmation per user per report; also no self-confirming is enforced in the route.
- **How does "active outage area" work?** Latest report per area in the last 12 h; if that latest report says `outage`, the area is active (`DISTINCT ON` query in `admin.js`).
- **How does the hour-of-day pattern work?** Counts outage/low-voltage reports by `EXTRACT(HOUR …)` over 14 days; the frontend highlights the peak hour.
- **Why localStorage for the token?** Simple for a static, cross-origin site. Trade-off: readable by injected JS, which is why XSS escaping matters. HttpOnly cookies are the alternative but need same-site/CORS-credential setup.
- **What would you improve?** Geolocation/maps, expiring old reports automatically, email verification & password reset, push notifications, report abuse flags, tests, pagination cursors.

## Bug you can tell as a story
The multi-filter search used `sql.replace('?', '$n')`, which replaces only the first `?`. The area filter has two (`area ILIKE ? OR city ILIKE ?`), so Postgres got a stray `?` and threw a syntax error. Fix: `replace(/\?/g, …)` so both use the same placeholder number.
