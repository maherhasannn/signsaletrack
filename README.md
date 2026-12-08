# SignSaleTrack

Signsaletrack tracks temp sign walkers' hours: check-in and clock-out with photos and GPS, manager approvals, live dashboards for managers and liquidators, and billable-hours exports to Excel.

The full product spec is in [`docs/SPEC.md`](docs/SPEC.md).

## Stack
- Next.js 16 (App Router) on Vercel at **signsaletrack.com**
- Neon Postgres + Drizzle ORM (`src/db/schema.ts`, migrations in `drizzle/`)
- Better Auth (email + password). Only invited emails can sign up.
- Vercel Blob (private) for photos. Local dev falls back to `.data/`.
- Resend for email, Twilio for text messages (off until 10DLC registration is done)
- Google Maps for geocoding, time zones and maps. Without a key, maps fall back to OpenStreetMap and time zones are taken from the state.
- Vercel Cron:
  - `/api/cron/tick` every 5 minutes: no-shows, long-shift alerts, missed hourly pings
  - `/api/cron/purge` daily: deletes photos and locations after 180 days

## Local development
```bash
cp .env.example .env.local   # fill in values
npm install
npx drizzle-kit migrate      # apply schema
npm run dev
```
1. Sign up with `OWNER_EMAIL`, then create the organization at `/setup`.
2. Invite people from **Team**. They must sign up with the exact email they were invited with.

## Where things live
| Area | Path |
|---|---|
| Worker check-in page (mobile, EN/ES) | `src/app/w/[token]` + `src/app/api/w/[token]/*` |
| Spreadsheet import: parser, validation, publish | `src/lib/import/*`, `src/app/dashboard/deals/[id]/import` |
| Role scoping (owner / regional / assistant / liquidator) | `src/lib/scope.ts` |
| Notifications | `src/lib/notify.ts`, `src/lib/events.ts` |
| Excel export | `src/lib/export.ts`, `src/app/api/export` |

## Environment variables
See `.env.example`. Required in production:
- `DATABASE_URL`
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL` and `APP_URL` (both `https://signsaletrack.com`)
- `CRON_SECRET`
- `OWNER_EMAIL`
- `BLOB_READ_WRITE_TOKEN`
- `RESEND_API_KEY` and `EMAIL_FROM`
- `GOOGLE_MAPS_SERVER_KEY` and `NEXT_PUBLIC_GOOGLE_MAPS_KEY`
- `TWILIO_*`, once 10DLC registration is complete
