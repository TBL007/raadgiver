# Prompts

- her finner du alle prompts til ki gjort for kodingen av prosjektet i kronologisk rekefølge

## init

Read AGENTS.md in the repo root first and follow it for everything you do. Then build phase 1 of the booking app described there.

## Goal of phase 1

A running Next.js app with the database schema, authentication and seed data in place, so later phases (booking flow, advisor views, reminders) can build on it. No booking UI yet.

## Tasks

1. **Project setup**
   - Initialize Next.js (App Router, TypeScript) if not already done.
   - Add Drizzle ORM with the MariaDB/MySQL driver, Zod, Nodemailer, Better Auth, `ics`, and `@digdir/designsystemet-react`.
   - Add a `.env.example` listing every environment variable (database connection, `BETTER_AUTH_SECRET`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `CRON_SECRET`, `CANCEL_DEADLINE_HOURS`, `APP_BASE_URL`). Make sure `.env` is in `.gitignore`.

2. **Database schema** in `src/db/schema.ts`, with a generated migration
   - Better Auth tables: `user` (add a `role` column: `advisor` or `admin`), `session`, `account`, `verification`.
   - Domain tables: `advisor`, `category`, `advisorCategory`, `location`, `availabilityRule`, `availabilityException`, `booking`, `bookingSlot`, `emailOutbox`, `auditLog`, `siteContent`.
   - Follow the naming rules in AGENTS.md (camelCase columns, singular table names, UTC timestamps).
   - `bookingSlot` has the composite primary key `(advisorId, slotStart)` and a cascade-delete foreign key to `booking`.
   - `booking` stores `manageTokenHash`, `reminderSentAt`, `status`, `durationMinutes`, and the location copied at booking time.
   - `emailOutbox` has a unique constraint on `(bookingId, type, sendAfter)`.
   - Add indexes for the queries you expect (bookings by advisor and start time, outbox by status and `sendAfter`).
   - Use `utf8mb4`.

3. **Authentication**
   - Configure Better Auth in `src/lib/auth.ts` with the `emailOTP` plugin and the Drizzle adapter.
   - Mount the handler at `/api/auth/[...all]`.
   - Build `src/lib/mail.ts` (Nodemailer, Gmail SMTP, `server-only`) with a `sendMail` function. When `NODE_ENV !== "production"`, log the email and OTP code to the console.
   - Send the OTP email in Norwegian.
   - Build the `/logg-inn` page with the two steps (email, then code). All text in Norwegian.
   - Add `src/middleware.ts` that redirects unauthenticated users away from `/radgiver/*` and `/admin/*`. Also add a server-side helper `requireRole(role)` for use in route handlers and server actions, since middleware alone is not authorization.
   - Only users that already exist in the database may log in. There is no public sign-up.

4. **Core utilities** (with unit tests)
   - `src/lib/token.ts`: generate a 32-byte base64url token and hash it with SHA-256.
   - `src/lib/time.ts`: helpers to convert between UTC and `Europe/Oslo` and format dates with `nb-NO`.

5. **Seed script** in `scripts/seed.ts`
   - One admin user, two advisors with users, three categories, two locations, a few weekly availability rules.
   - Use clearly fake data and example email addresses.

6. **Base layout**
   - Root layout with `<html lang="nb">`, Designsystemet theme tokens in `src/styles/theme.css`, a header and a footer.
   - A placeholder home page.
   - `not-found.tsx` and `error.tsx` in Norwegian.
   - `GET /api/health` returning a simple status.

## Constraints

- Follow the language and naming rules in AGENTS.md strictly: English code, Norw
- egian UI text.
- Do not build the booking form, confirmation page, availability computation or cron endpoints yet.
- Do not add dependencies that are not listed above without explaining why.
- Keep route handlers thin and put logic in `src/lib/`.

## Working method

- Make small, focused commits with clear English messages.
- Run lint, type-check and tests before finishing.
- When done, summarize what you built, how to run it locally (including migrations and seeding), and anything you decided that was not specified.

If something in the spec is ambiguous, pick the simplest option that fits AGENTS.md and note the assumption in your summary instead of stopping.
