# SignSaleTrack — Product Spec (v1)

SignSaleTrack tracks temp sign-holders ("walkers") at retail liquidation sales: browser-based check-in with photos + GPS, manager approval, hierarchical dashboards, view-only liquidator dashboards, weekly deal imports from Excel, and billable-hours exports.

Domain: signsaletrack.com (Vercel). Reference product: getonpost.com (OnPost).

## 1. Scale & constraints
- Regions: US, Canada, Mexico. Store-local time zones everywhere.
- Workers: up to ~200k total in the database; 500–700 per day on average, peaks ~4,000 per day.
- Workers use any phone, including disposable or free smartphones. **No app install.** The worker flow must be a light, mobile-first web page that works on slow connections, with photos compressed on the device before upload.
- Photos and location records are kept for **6 months**, then purged automatically.

## 2. Roles & organization
One **organization** (SignSaleTrack). The schema supports several orgs.

| Role | Created by | Sees | Can do |
|---|---|---|---|
| **Owner** (first: mmmaherhasan@gmail.com; may be several) | Owner | Everything | Everything; approves check-ins as backup |
| **Regional manager (RM)** | Owner invites | Their own deals/stores/workers, plus their assistants' | Fill shifts, manage worker DB, send/resend links, approve, adjust times, export, alert settings |
| **Assistant manager** | RM invites (no owner approval needed; owner sees it) | Workers/stores their RM delegates to them | Same as RM within that scope |
| **Liquidator contact** (e.g. a GA consultant/DM) | Owner invites; shares access link manually | Only the stores the owner assigns to them; **last 14 days only** | View-only: live status, approved check-ins, photos, locations. No exports, no worker contact info |

- **Joining:** the owner (or an RM, for assistants) adds an email to the org with a role. That person signs up with email and password, and **only approved emails can join**. Invites are sent by email, and the owner also gets a **"copy invite link"** button.
- **REP aliases:** an owner-editable table that maps spreadsheet REP values (e.g. `DP`, `LUKE`, `LS`, `P DUNK`) to a member. Several aliases can map to one person.

## 3. Deals & spreadsheet import
- A **deal** = a store brand for one date range (usually one week). For example, "Family Dollar 16 — Nov 6–8, 2026". A deal can involve several liquidator companies (GA, GB, SB360, …).
- The owner uploads an .xlsx file each week. Formats vary between files, so the importer:
  1. Finds the header row and recognizes columns by name/synonym: store #, brand/banner, address, city, state, zip, liquidator company (`Co`), consultant/supervisor name/phone/email, number of walkers, day columns with times, discount message, REP.
  2. Shows a **preview grid** with one row per store and one column per day. **The importer fills in no defaults.** Any missing value (deal dates, days, shift times, walker count, liquidator company, unknown REP alias) is highlighted, and the owner fills it in before publishing. Bulk-fill tools help, e.g. "set all empty cells in this column to 11am–4pm × 2".
  3. The owner can also assign each store to a **liquidator contact** on the preview screen. Contacts are matched or created from the consultant name/email, which the owner confirms.
  4. **Publishing** creates stores (reused across deals by brand + store #), deal-stores, and **shift slots** (one per walker per day). It also geocodes addresses to get coordinates and a time zone. Each RM immediately sees the slots they need to fill.
- The example files (Saks O5, FD16, Leslie's) are not loaded as data.

## 4. Workers
- **Worker database:** name, phone and/or email (at least one), city, state, first-shift store (filled automatically), language (EN/ES), status, notes.
  - An RM sees workers they have hired, i.e. added or used. The owner sees **all** workers.
- **Self-registration:** a public form at `/join` collects name, phone, email, city/state, preferred language, and SMS consent. The applicant then goes into an approval queue for a chosen RM (or the owner). Approved applicants join the worker database.
- **Filling shifts:** the RM assigns workers to slots in their deal stores. When the RM clicks **Send link**, the worker gets **one personal link per deal week**, by text and/or email.
- **Shift Rules:** at the first check-in of each deal week, the worker must tap "I agree" to the rules. The rules text is editable by the owner.
- **Consent screen:** shown only for stores in Canada.

## 5. Worker check-in flow (`/w/<token>`)
The page shows today's shift (store, address, time, discount message, sign text) and has an EN/ES toggle.

**Check-in** (all of these must be completed to submit):
1. Name: pre-filled, worker confirms.
2. **Photo 1:** the paper sign-in sheet inside the store.
3. **Photo 2:** the signs (usually picked up in the store).
   - Both photos are **live camera capture only** (no gallery). Each records capture time and GPS.
4. Location permission.
   - If GPS is denied or unavailable, submission is still **allowed** but gets a **red flag**.
   - If any photo's location is **more than 800 m from the store**, the check-in is **flagged**, not blocked.
- **Paid time starts at the submission time.** Managers can adjust it.
- The check-in goes to the approver as **pending**.
  - The approver is the RM by default, or the assistant the RM has delegated that worker or store to. Owners can also approve as backup.
  - **Approve:** the check-in appears on the assigned liquidator's dashboard, and liquidator notifications go out.
  - **Reject:** a reason is recorded. The worker's link stays usable, and the RM clicks **Resend link** to have them redo it.

**While clocked in:** a large **"I'm on post"** button captures GPS and time. An hourly reminder appears on the page (vibration/sound if allowed). Missed hourly check-ins are flagged but **do not change hours**.

**Clock-out:** a button on the same link, plus **one photo of the sign-out sheet** (camera only) with GPS. It is just recorded, with no approval step.

**Automatic flags:**
- **No-show:** the slot has no check-in **30 minutes after the shift's start** (e.g. 11:30 for an 11am start).
- **Long shift:** no clock-out **6 hours after shift start**. The RM is alerted. There is no automatic clock-out.

## 6. Dashboards
- **Owner:** the whole org chart (owner → RMs → assistants → workers), a live board (pending, on post, late, no-show, clocked out, flagged) filterable by deal/RM/store/date, an approvals queue, a worker database, deals and imports, member and invite management, REP aliases, liquidator contacts and store assignments, alert settings, and the shift-rules text.
- **RM / assistant:** the same screens, limited to their scope.
- **Liquidator:** view-only, limited to their stores and the last 14 days. Shows a live status per store and day. Drilling in shows the check-in photos, a map of the locations (check-in photos, hourly pings, clock-out), and times.
- **Drill-in on a shift:** all photos, a map with every GPS point and its distance from the store, a timeline, flags, the approval record, and time adjustments with a reason (shown in the audit log).

## 7. Hours & export
- **Hours = exact clock-in to clock-out** time, including manager adjustments. **No rounding, no cap.** Hours are shown in decimal form, e.g. 4.62.
- **Excel export** (owner, RM, assistant; any date range and filter):
  - Main sheet: **one row per store per day** with date, deal, brand, store #, city, state, liquidator, REP/manager, scheduled hours, actual billable hours (shown as "8.7 / 10"), and the number of workers who checked in.
  - Summary tab by **manager**.
  - Summary tab by **liquidator**.

## 8. Notifications
- **Events:** check-in submitted, approved, rejected, clock-out, no-show, long-shift flag, out-of-geofence or no-GPS flag.
- **RMs and assistants** choose text, email, or none for each event.
- **Liquidator contacts** choose text, email, or none, and are notified only on **approval** and **clock-out** for their stores.
- **Workers** receive their deal-week link and resent links.
- **Channels:**
  - Email goes through Resend from signsaletrack.com.
  - Text goes through Twilio and is turned on once 10DLC registration is complete (needs the EIN). Until then, everything is email-only.
  - Text messages include STOP/HELP handling.

## 9. Retention, audit, security
- Photos, pings, and photo GPS data are purged after 180 days by a daily cron job.
- Hours records are kept (no photos or locations).
- Liquidators are limited to 14 days by query.
- Photos are stored in a private bucket and served only through short-lived signed URLs after a permission check.
- Worker link tokens are random, stored only as a hash, and can be rotated.
- An audit log records approvals, rejections, time adjustments, role changes, and link sends.

## 10. Tech
- **App:** Next.js (App Router, TypeScript) on Vercel, at signsaletrack.com.
- **Database:** Neon Postgres + Drizzle ORM.
- **Auth:** Better Auth (email + password) plus our own org membership and roles.
- **Photos:** Vercel Blob (private), compressed on the device to about 250 KB.
- **Maps:** Google Maps (geocoding, time zone, map display).
- **Email:** Resend. **Text:** Twilio (later).
- **Excel:** exceljs for both import and export.
- **Scheduled jobs:** Vercel Cron for no-show and long-shift checks (every 5 minutes) and the retention purge (daily).
