# Rådgivertime

Appointment booking for student advisors, styled after Innlandet fylke. This is
a university project, not an official county service.

Phase 1 contains the application shell: database schema and migration,
Better Auth email-OTP login, shared time/token utilities with tests, seed data,
and placeholder pages. The public booking flow is not built yet.

## Requirements

- Node.js 22 or newer
- MariaDB 10.6+ or MySQL 8+
- A Gmail account with an App Password for sending email

## Setup

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local`, create an empty database, then run:

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `APP_BASE_URL` | Public base URL, used for links |
| `BETTER_AUTH_URL` | Base URL used by Better Auth |
| `BETTER_AUTH_SECRET` | Secret for signing sessions and OTP data |
| `DATABASE_URL` | `mysql://user:password@host:3306/database` |
| `GMAIL_USER` | Gmail address used as sender |
| `GMAIL_APP_PASSWORD` | Gmail App Password |
| `CRON_SECRET` | Shared secret for `/api/cron/*` |
| `CANCEL_DEADLINE_HOURS` | Hours before a booking when changes close |

If a local MariaDB user uses `caching_sha2_password` without TLS, append
`?allowPublicKeyRetrieval=true` to `DATABASE_URL` for local development. The app
allows this automatically outside production. Use TLS with a trusted
certificate in production.

### Seed accounts

The seed script creates three accounts. There is no public sign-up; sign in at
`/logg-inn` with a one-time code. In development the code is printed in the
terminal, and sending continues only when Gmail credentials are present.

| Email | Role |
| --- | --- |
| `admin@example.com` | admin |
| `ola.nordmann@example.com` | advisor |
| `kari.nordmann@example.com` | advisor |

The script also creates categories, two locations, and weekly availability for
the two advisors. It is safe to run more than once: it updates the seeded
records and rebuilds their rules and category links.

## Scripts

```bash
npm run dev          # start the dev server
npm run build        # production build
npm run start        # run the production build
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm test             # node:test through tsx
npm run db:generate  # generate a migration from the schema
npm run db:migrate   # apply migrations
npm run db:seed      # insert development data
```

## Structure

```
src/
  app/            pages and API routes
  components/     shared UI
  db/             Drizzle schema and generated migrations
  lib/            auth, database, mail, session, time and token helpers
  styles/         Designsystemet theme overrides
scripts/          seed script
```

## Implementation notes

- `src/proxy.ts` is the Next.js 16 name for the file convention previously
  called middleware. It only performs an optimistic cookie check; real
  authorization happens in `requireRole` on the server.
- All timestamps use Drizzle `datetime` columns and `Date` values. Drizzle
  serializes them as UTC strings; display uses `Europe/Oslo`.
- `bookingSlot` has a composite primary key on `(advisorId, slotStart)`. A
  duplicate-key error is the database-level guarantee against double booking.
- Management links use a 32-byte token; only its SHA-256 hash is stored in
  `booking.manageTokenHash`.
- Emails are sent through Gmail SMTP. In development the message text is logged
  to the console and Gmail credentials are optional.
- Tokens, sessions and roles live in `user`/`session`/`account`/`verification`,
  matching the Better Auth Drizzle schema.
