<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## Project

Appointment booking system for student advisors (rådgivere), styled after Innlandet fylke. University project, not a real county service.

- Students book an advisor's time without logging in. They get a confirmation email with a personal link to change or cancel.
- Advisors manage their own bookings, availability, categories and locations.
- Admins see all bookings and manage advisors (soft-disable only).

## Project context and design

Phase 2 is a working prototype of the public part of the counselling site for
Hamar katedralskole. The visual reference is the school's page on
`hamar-katedral.vgs.no` and the Innlandet fylke profile, not a generic
administrative app.

- Brand colours: `#009d4f` (accents, borders, icons, large text), `#005850`
  (filled buttons and any surface with white text), and the grays `#cfd2d3`,
  `#6f7271`, `#3d4543`. White on `#009d4f` fails WCAG AA for normal text, so
  filled surfaces use the dark green.
- Secondary profile colours are used sparingly and never as the only state cue.
- Fonts are Roboto for body text and Roboto Slab for headings, loaded with
  `next/font/google`. The Designsystemet token is `--ds-font-family`.
- The cut-corner shape is used only on the hero, the social-pedagogical callout
  and the "Ledige tider" box. Never on an element that can receive keyboard
  focus.
- The logo files live in `public/brand/` and are referenced from one component
  only, with the alt text "Hamar katedralskole".
- Use Designsystemet components and tokens before writing custom CSS. Shared
  content such as navigation, footer links and contact details belongs in
  `src/lib/site.ts`.

Phase 2 contains the public pages, the booking flow, resource search, the
personal booking page, a read-only admin list, docs and seed data. Email
delivery, reminders, change/cancel and advisor/admin editing are later phases;
placeholders are acceptable, silently broken features are not.

## Stack

- Next.js (App Router), TypeScript
- Better Auth with the `emailOTP` plugin (email + one-time code)
- MariaDB with Drizzle ORM and migrations
- Zod for all input validation
- Nodemailer via smtp.gmail.com (dedicated Gmail account, App Password)
- Designsystemet (`@digdir/designsystemet-react`) with Innlandet fylke theme tokens
- `ics` for calendar files
- Deployed on Ubuntu: nginx (HTTPS reverse proxy), systemd, cron

Check the installed Next.js version's docs before using APIs from memory. Do not assume older conventions.

## Language rules

- **Code is English.** Variables, functions, comments, commit messages, enum values, API error codes.
- **Everything the user sees is Norwegian (bokmål).** UI text, validation messages, error pages, emails, page titles. Set `<html lang="nb">`.
- Dates use `nb-NO` and `Europe/Oslo`.
- Database enum values stay English (`booked`, `cancelledByStudent`). Map them to Norwegian labels in the UI layer, never store Norwegian labels.

## Naming conventions

- camelCase: variables, functions, files in `lib/` (`bookingService.ts`), database columns (`startAt`, `advisorId`).
- PascalCase: types, interfaces, React components (`Booking`, `BookingStatus`, `BookingForm.tsx`).
- Table names are singular camelCase (`booking`, `bookingSlot`, `emailOutbox`).
- URL paths and route folders are lowercase kebab-case. Page routes are Norwegian (`/logg-inn`, `/radgiver`, `/time/[token]`). API routes are English (`/api/advisor/bookings`).
- No `any`. Prefer types inferred from the Drizzle schema and Zod schemas.

## Project structure

```
src/
  app/            pages and API routes
  components/     UI components
  lib/            business logic: auth, db, mail, token, availability,
                  bookingService, outbox, ics, time
  db/             schema.ts and migrations
  types/          shared types
  styles/         theme based on Designsystemet
scripts/          seed, first admin and server scripts (database backup)
```

Keep business logic in `lib/`. Route handlers and server actions stay thin: validate, authorize, call a service, return.

## Routes

Public pages: `/`, `/ressurser`, `/time/[token]`, `/logg-inn`, `/personvern`, `/tilgjengelighet`
Advisor pages: `/radgiver`, `/radgiver/tilgjengelighet`, `/radgiver/kategorier`, `/radgiver/steder`
Admin pages: `/admin`, `/admin/timer`, `/admin/radgivere`

API groups: `/api/advisors`, `/api/availability`, `/api/bookings`, `/api/resources`, `/api/categories`, `/api/locations`, `/api/advisor/*`, `/api/admin/*`, `/api/cron/*`, `/api/auth/[...all]`, `/api/health`

## Data and business rules

- Store all timestamps in UTC. Convert to `Europe/Oslo` only for display. Watch DST when generating recurring availability.
- **No double booking.** Each booking inserts one `bookingSlot` row per 15 minutes (`advisorId + slotStart` is the primary key). Create the booking and its slots in a single transaction. A duplicate-key error means the time was taken. Cancelling deletes the slots.
- Booking durations are 15, 30 or 45 minutes.
- "Change booking" means: create the new booking and cancel the old one in the same transaction.
- Availability is computed from `availabilityRule` (weekly) and `availabilityException` (single days), minus `bookingSlot`. Free times are never stored as rows.
- Advisors are never deleted. Disabling sets `active = false` and `disabledAt`. Hide disabled advisors from public lists and block new bookings, but keep all existing data.
- Changing the location of a rule or exception updates affected future bookings and queues a `locationChanged` email for each.

## Security rules

- Booking management links use a random 32-byte token. Store only its SHA-256 hash in `booking.manageTokenHash`. Never log or store the plain token.
- Enforce roles (`advisor`, `admin`) on the server in every route handler and server action. Hiding buttons in the UI is not authorization.
- Advisors may only access their own bookings, rules and exceptions.
- Validate all input with Zod, including route params and query strings.
- `/api/cron/*` requires the `x-cron-secret` header and must only be reachable from localhost.
- Booking pages send `Cache-Control: no-store`, `noindex` and `Referrer-Policy: no-referrer`.
- Never commit secrets. Configuration comes from environment variables (database, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `CRON_SECRET`, `CANCEL_DEADLINE_HOURS`).
- Use parameterized queries only. Never build SQL from strings.

## Email

- Never send email inside the request that creates a booking. Insert a row in `emailOutbox` and let `/api/cron/send-outbox` deliver it with retries.
- `emailOutbox` is only for booking email. Login codes are sent directly by the `emailOTP` callback through the shared pooled transporter and are never queued, because the outbox stores message content in plain text.
- Do not await the OTP send inside `sendVerificationOTP`. Attach `.catch` that logs the error without the code, so existing and unknown addresses take the same time.
- Email types: `confirmation`, `reminder`, `locationChanged`, `cancelled`, `changed`.
- Reminders go out 24 hours before the booking. `reminderSentAt` prevents duplicates.
- Send HTML and plain text. Attach an `.ics` file to confirmations, with a stable `UID` per booking and an increasing `SEQUENCE` on changes.
- When `NODE_ENV !== "production"`, log email contents and OTP codes to the console as a fallback.
- Keep email code behind `import "server-only"`.

## UI rules

- Use Designsystemet components and tokens before writing custom CSS.
- Responsive from phone width up. Accessibility (UU) matters: keyboard navigation, visible focus, sufficient contrast, labels on all inputs, `role="status"` on confirmation banners.
- Do not rely on color alone to show state.
- Wireframes for all pages live in the design canvas. Follow their structure unless told otherwise.

## Search, sort and filter

- Search, sort and filter controls never change the page URL. They live in client state in a client component; do not use `router.push`, `router.replace` or `<Link>` for these controls.
- Small lists are loaded once on the server and filtered with `useMemo` in the browser. Use `useDeferredValue` for free-text search and keep the search field focused.
- Larger data sets call an API route with `fetch`. Query parameters in the fetch call are fine. Debounce the search input by about 250 ms, cancel stale requests with `AbortController`, and keep the previous results visible while loading.
- Topic and segment filters are buttons with `aria-pressed`, and the result count is announced in an `aria-live="polite"` region.

## Commands

Adjust if the repository's scripts differ.

```
npm run dev          start the dev server
npm run build        production build
npm run lint         lint
npx drizzle-kit generate   create a migration from schema changes
npx drizzle-kit migrate    apply migrations
```

## Testing

Write tests for the logic where bugs hide:

- availability computation, including DST changes
- overlap and double-booking protection
- token generation and hashing
- cancel and change flows
- reminder selection (no duplicates)

## Do not

- Delete advisors or bookings from the database through the app.
- Put Norwegian text in code identifiers or Norwegian labels in the database.
- Skip the outbox by calling the mail transporter directly from request handlers.
- Add dependencies without a clear need. Prefer what is already in the stack.
- Rewrite unrelated files while fixing a specific problem.
