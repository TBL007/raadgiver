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

Read AGENTS.md first and follow it. This is phase 2 (revised). Phase 1 (setup, schema, auth, seed) is already in the repo.

## Context: a university prototype

This is a university assignment. The task: build a prototype of an updated website for the education and career counselling ("Utdannings- og yrkesrådgiver") page of Hamar katedralskole (current page: https://www.hamar-katedral.vgs.no/hovedmeny/for-elever/elevtjenesten-og-ppt/utdannings-og-yrkesradgiver/). It must follow the school's design profile (the school's colors and logo are mandatory) but be more modern and user-friendly. It reuses the content of the existing page, presented in a more engaging and clear way. It is NOT the official site and will not be used by the real school.

Assignment requirements to cover:

- A front page with clear information about the counselling offer, contact information, and how students get guidance.
- A subpage with useful resources, links and information about education and career choices.
- Responsive (mobile friendly).
- The school's colors and logo.
- A form to request a guidance appointment. Form data is stored in the database and shown on its own page.
- Hosted on the Ubuntu server. Version control and documentation on GitHub. Database modelling that documents the data structure.
- Optional: full CRUD for appointment requests, choosing advisor or category, login for advisors/admin, search or filtering on the resource pages.

All user-facing text is Norwegian bokmål, informal "du" form. Add a short "Project context and design" section to AGENTS.md summarizing this and the design rules below, and update its routes list.

## Part 0: Schema additions (new migration)

- `advisor`: add `publicEmail` (varchar, nullable), `phone` (varchar, nullable, if missing) and `photoUrl` (nullable, if missing). `publicEmail` is display only and is never used for login or sending. Programs and classes are NOT separate columns: they live in the advisor's description field as plain text.
- New table `resourceTopic`: `id`, `name`, `slug` (unique), `sortOrder`.
- New table `resource`: `id`, `title`, `description`, `url`, `topicId` (FK to `resourceTopic`), `sortOrder`, `active`, `createdAt`, `updatedAt`.

## Part 1: Design: the school's profile, with a modern feel

### 1.1 Fonts

- **Roboto** for all body text. **Roboto Slab** only for headings and text that should stand out. Fallback: Arial, sans-serif.
- Load both with `next/font/google` (self-hosted at build time) and wire them into the Designsystemet theme through its font-family token (check the docs for the exact token name).

### 1.2 Colors (HEX)

Primary: green `#009d4f`, dark green `#005850`, grays `#cfd2d3` (light), `#6f7271` (mid), `#3d4543` (dark).
Secondary, sparingly: yellow `#ffb600`, deep purple `#3d1152`, navy `#002e6d`, plum `#6f1d46`, violet `#592c82`, blue `#0055b8`, crimson `#960048`, lime `#e0e622`, lilac `#c19ade`, light blue `#92c0e9`, pink `#f3b2db`.

Rules:

- Put the palette in `src/styles/theme.css` as tokens and configure the Designsystemet theme with `#009d4f` as brand color. No hardcoded colors in components.
- **Accessibility:** white text on `#009d4f` is only about 3.5:1 and fails WCAG AA for normal text. Use `#005850` for filled buttons, banners and any surface with white text. Use `#009d4f` for accents, borders, icons and large text. Link text is `#005850` on white.
- Never rely on color alone to show state.

### 1.3 Modern, friendly look (within the profile)

- Generous white space, large readable type, clear visual hierarchy, one primary action per section.
- Card-based layout with consistent radius and spacing. Mobile first.
- Recurring shape from the profile: a rectangle with one 45-degree cut corner, for example `clip-path: polygon(0 0, calc(100% - 24px) 0, 100% 24px, 100% 100%, 0 100%)`. Use it on the hero, the callout and the "Ledige tider" box. Never on focusable elements or inputs, because it would clip focus outlines.
- Icons: Iconoir (the icon pack named in the profile), one icon per topic card. Add `iconoir-react` for this. It is the only new dependency allowed in this phase. Icons are decorative (`aria-hidden`) unless they carry meaning.
- Photos: placeholders only.
- Respect `prefers-reduced-motion`. Keep animation minimal.

### 1.4 Logo

- Use the school's logo: https://www.hamar-katedral.vgs.no/handlers/bv.ashx/ie2be688c-6840-48bc-af84-5bf92fbdbf88/hamar-katedralskole.svg (header) and https://www.hamar-katedral.vgs.no/handlers/bv.ashx/i12fb69a2-474c-4704-87c1-8fc881c621ba/w1200/q376/kcd6c4e5c1e24/hamar-katedralskole.png (footer).
- Download both into `public/brand/` and reference them from one component only. Never recolor, stretch or crop. Keep clear space around the logo equal to the height of the letter "I" in the logo name. Alt text: "Hamar katedralskole".

## Part 2: Global shell

### 2.1 Prototype notice

A slim banner above the header on every page: "Prototype laget som skoleoppgave. Dette er ikke den offisielle nettsiden til Hamar katedralskole." with a link to https://www.hamar-katedral.vgs.no/. Not dismissible.

### 2.2 Header (modeled on the school's)

- Skip links at the very top: "Hopp til innhold", "Hopp til meny".
- Utility row: "Til skolens nettside" (https://www.hamar-katedral.vgs.no/), "Ledige stillinger" (https://innlandetfylke.no/om-fylkeskommunen/ledige-stillinger/), "INNsia – elever i vgs" (https://innlandet.sharepoint.com/sites/INNsia-Eleverivideregendeskole).
- Logo on the left. Main navigation: Forside (`/`), Ressurser (`/ressurser`), and a highlighted "Bestill time" button (`/#bestill`). On mobile the navigation collapses behind a "Meny" button (a real `<button>` with `aria-expanded`).
- Breadcrumb ("Du er her:") on subpages only, for example Forsiden › Ressurser. `nav` with an accessible label and `aria-current="page"` on the last item.

### 2.3 Footer (as on the school's page, stacked on mobile)

- Footer logo (PNG).
- **"Kontakt oss":** Telefon 62 54 42 00; "Send e-post" (mailto:post.hamar.katedralskole@innlandetfylke.no); Besøksadresse Ringgata 235, 2315 Hamar; Postadresse with a link "Se nærmere informasjon" (https://www.hamar-katedral.vgs.no/hovedmeny/kontakt-oss/kontaktinformasjon/).
- **"Videregående skoler i Innlandet":** links to https://www.<host>.vgs.no/ for: Elverum (elverum), Gausdal (gausdal), Gjøvik (gjovik), Hadeland (hadeland), Hamar katedralskole (hamar-katedral), Jønsberg (jonsberg), Lena-Valle (lena-valle), Lillehammer (lillehammer), Nord-Gudbrandsdal (n-g), Nord-Østerdal (nord-osterdal), Raufoss (raufoss), Ringsaker (ringsaker), Sentrum (sentrum), Solør (soloer), Stange (stange), Storhamar (storhamar), Storsteigen (storsteigen), Trysil (trysil), Valdres (valdres), Vinstra (vinstra), Øvrebyen (ovrebyen). Keep them in one data file. On mobile put the list inside a `<details>`.
- **"Følg oss":** Facebook (https://www.facebook.com/hamarkatedralskole/), Instagram (https://www.instagram.com/hamarkatedralskole1153/), Innlandet fylkeskommune (https://innlandetfylke.no/).
- **Bottom row:** Personvern (`/personvern`), Tilgjengelighet (`/tilgjengelighet`), Informasjonskapsler (https://innlandetfylke.no/om-fylkeskommunen/informasjonskapsler/), Rådgiver-innlogging (`/logg-inn`), "Til toppen".

## Part 3: Pages

The frontend from phase 1 deviates from the intended design. First audit the current pages and components and list every deviation. Then fix them with the smallest changes that work. Do not touch working auth, database or utility code. Keep using Designsystemet components.

### 3.1 Front page `/` (top to bottom)

1. **Hero** (cut-corner, dark green `#005850`, white text): `h1` "Utdannings- og yrkesrådgiver", intro "Vi hjelper deg med å ta gode valg.", a primary button "Bestill time" (to `#bestill`), a secondary button "Se ressurser" (to `/ressurser`), and the small note "Du kan også si fra i resepsjonen, telefon 62 54 42 00."
2. **"Slik får du veiledning"**: three numbered step cards: 1) "Velg rådgiver og tid", 2) "Fortell kort hva du trenger hjelp til", 3) "Få bekreftelse på e-post. Du kan endre eller avbestille." Keep text short.
3. **"Hva kan vi hjelpe deg med?"**: intro "La oss hjelpe deg med å planlegge din egen karriere." Five cards with an icon each: veiledning i valg av yrke og utdanning, også i utlandet; opplæring i å finne informasjon og bruke veiledningsverktøy; informasjon om frister, krav og finansiering; informasjon om yrker og arbeidsmarked; veiledning i å søke jobb.
4. **Callout "Trenger du noen å snakke med?"** (cut-corner, light gray `#cfd2d3` background): "Problemene kan være knyttet til venner, familie eller klassekamerater. En sosialpedagogisk rådgiver hjelper deg. Vi kan også ta kontakt med andre som kan hjelpe utenfor skolen."
5. **"Rådgivere"**: heading plus "Finn den rådgiveren som har ansvar for din klasse." One card per active advisor from the database: photo (placeholder unless `photoUrl` is set), name, title, the description text (plain text with line breaks preserved, for example `white-space: pre-line`, no markdown library), telefon (`tel:` link) and e-post (`mailto:` link from `publicEmail`) when set, and a "Bestill time" button that preselects that advisor and scrolls to the form. On mobile the cards form a horizontally scrolling row.
6. **"Bestill time"** (`id="bestill"`):
   - Left column: select Rådgiver, select Kategori, and a Lengde choice (15 / 30 / 45 min).
   - Right column: a cut-corner box "Ledige tider" with the available start times as selectable options.
   - Below, full width: Grunn for timen (optional textarea, helper text "Ikke skriv sensitive opplysninger her. Det kan du ta opp i timen."), Navn, E-post, and a primary "Send inn" button. A small link: "Slik behandler vi opplysningene dine" (`/personvern`).
   - On mobile everything is one column.
7. **"Kontakt oss"**: a short section with the school's phone, e-post and besøksadresse from 2.3, and the sentence "Du kan også si fra i resepsjonen."

### 3.2 Resource page `/ressurser`

- `h1` "Ressurser og nyttige lenker" and a short intro. Breadcrumb Forsiden › Ressurser.
- **"Slik tar du gode valg"**: four short step cards (Utforsk yrker og utdanninger; Sjekk frister, krav og finansiering; Snakk med en rådgiver; Søk og følg opp). Text derived from the counselling offer on the existing page. The last card links to `/#bestill`.
- **Search and filter:** a labelled search field (`q`) and topic filter (`tema`, links or checkboxes with `aria-current`/`aria-pressed`), implemented server-side with URL search params so results are shareable. Show a result count ("12 ressurser"), a "Nullstill filter" link, and an empty state ("Fant ingen ressurser. Prøv et annet søk.").
- **Resource cards:** title, short description, topic tag, and a link to the external page (`rel="noopener noreferrer"`; visible text states it opens in a new tab).
- Data comes from the `resource` and `resourceTopic` tables through `src/lib/resources.ts`. Add `GET /api/resources?q=&topic=` as well.

### 3.3 Other pages (structure only, details in later phases)

- `/logg-inn`: one centered card with "Steg 1: E-post", "Steg 2: Engangskode" and "Send ny kode".
- `/time/[token]`: a narrow column (max ~680px): green status banner (dark green, white text), `h1` "Din time hos {rådgiver}", a details box (Tid, Rådgiver, Kategori, Sted, Grunn), and a button row.
- `/radgiver/*` and `/admin/*`: header plus a left sidebar and main area. Placeholders only, but add a basic read-only list of all booking requests at `/admin/timer` (date, advisor, category, student name, e-post, status), since form data must be viewable on its own page.
- `/personvern`: short page explaining what the prototype stores (navn, e-post, grunn for timen, tidspunkt), why, who can see it (the advisor and administrators), the planned retention (12 months after the appointment), and that this is a school assignment.
- `/tilgjengelighet`: short own page describing the accessibility measures (keyboard use, contrast, language, semantic structure) and how to report problems, clearly marked as part of the prototype.

## Part 4: Availability and the booking flow

### 4.1 Availability computation (`src/lib/availability.ts`)

- Inputs: `advisorId`, `categoryId`, `durationMinutes` (15, 30 or 45), date range (default horizon: next 30 days, a constant).
- Weekly `availabilityRule` rows store local times (`Europe/Oslo`) with `validFrom` and `validTo`. Expand into concrete windows per date and convert to UTC. Handle DST correctly (last Sunday of March and October).
- Apply `availabilityException` rows: `blocked` removes the window, `extra` adds one, `location_override` changes the location only.
- Cut windows into a 15-minute grid. A start time is available when all needed grid slots lie inside one window and none exist in `bookingSlot` for that advisor. Never return past times.
- Return start times with the location that applies. Only active advisors, and only categories linked through `advisorCategory`.

### 4.2 API routes

- `GET /api/advisors`: active advisors with display data and categories.
- `GET /api/advisors/[id]/categories`
- `GET /api/availability?advisorId=&categoryId=&duration=&from=&to=`: Zod-validated, returns UTC start times grouped by date.
- `POST /api/bookings`:
  1. Validate with Zod (advisorId, categoryId, durationMinutes, startAt, studentName, studentEmail, reason max 500). Norwegian validation messages.
  2. Re-check server-side that the start time is valid. Do not trust the client.
  3. In one transaction: insert `booking` (location copied from rule or exception, status `booked`, `manageTokenHash`), then one `bookingSlot` row per 15 minutes.
  4. A duplicate-key error on `bookingSlot` returns 409 with code `slotTaken`. The UI shows a Norwegian message and reloads the times.
  5. Insert `confirmation` and `reminder` rows in `emailOutbox` (reminder `sendAfter` = start minus 24 hours). Do not send email in the request.
  6. Return the plain token once and redirect to `/time/[token]?ny=1`. Store only the hash.

### 4.3 Booking form (client component)

- Choosing an advisor loads their categories. Once advisor, category and length are chosen, fetch and show times grouped by date. Changing any of the three clears the selected time.
- Times are an accessible radio group, not clickable divs. Every input has a visible label. Show an error summary plus field errors in Norwegian, loading and empty states ("Ingen ledige tider i denne perioden"), and disable submit while sending.

### 4.4 Minimal confirmation page `/time/[token]`

- Look up by token hash, `notFound()` otherwise. Green banner only with `?ny=1`. Show details as in 3.3, in `Europe/Oslo` with `nb-NO`.
- "Legg til i kalender", "Endre time" and "Avbestill time" may be disabled placeholders (phase 3).
- Headers: `Cache-Control: no-store`, `noindex`, `Referrer-Policy: no-referrer`.

## Part 5: GitHub and documentation

- `README.md` in the repo root, in Norwegian: what the project is (a school prototype), features, tech stack, project structure, how to run locally (environment variables from `.env.example`, install, migrate, seed, start), scripts, a short deployment overview (without secrets), conventions (language and naming), and a screenshots section with placeholders.
- `docs/database.md`: the data model. Include a Mermaid `erDiagram` containing every table with its keys and relationships, plus one or two sentences per table and the key design decisions (UTC timestamps, `bookingSlot` primary key prevents double booking, soft-disable of advisors, only the token hash is stored, email outbox). **Update this file in the same commit as every schema change.**
- `docs/api.md`: a list of routes with method, purpose and who may call them (public, advisor, admin, cron).
- `docs/design.md`: fonts, color tokens with contrast notes, the cut-corner shape, logo rules.
- Git: `.gitignore` (never commit `.env`), feature branches named `feature/<short-name>`, small commits with clear English messages.

## Seed data

- Keep the seed from phase 1 (default data). Do not add real staff names, phone numbers or email addresses, and do not copy advisor data from the school's website.
- Extend it only so everything works end to end: advisors linked to categories through `advisorCategory`, weekly rules for the next weeks, and one exception example.
- Add resource topics and about 12 resources. Topics: Valg av yrke og utdanning, Frister og søknad, Økonomi og finansiering, Yrker og arbeidsmarked, Søke jobb, Utdanning i utlandet, Å snakke med noen. Use only well-known official sites (for example utdanning.no, vilbli.no, samordnaopptak.no, lanekassen.no, nav.no, arbeidsplassen.nav.no, ung.no, hkdir.no), write short Norwegian descriptions, and verify that every URL resolves. Drop any that do not.
- Login users use placeholder addresses such as `advisor1@example.test`. Never put real staff addresses in `user.email`.

## Tests

- Availability: weekly expansion, exceptions, DST transitions, durations 15/30/45, bookings blocking slots, past times excluded.
- Booking: success creates 1 to 3 slot rows, two concurrent bookings for the same time give exactly one success, invalid start time rejected.
- Token: only the hash is stored.
- Resources: search and topic filter return the expected results, including the empty state.

## Constraints

- Follow the language and naming rules in AGENTS.md. Thin route handlers, logic in `src/lib/`.
- No emailing, cron endpoints, cancel/change logic, or advisor/admin features beyond the placeholders and the read-only request list in this phase.
- No new dependencies without a stated reason (the only pre-approved one is `iconoir-react`).
- Keyboard operable everywhere, visible focus, labels on all inputs, sufficient contrast, `<html lang="nb">`.

## Working method

Small commits with clear English messages. Run lint, type-check and tests before finishing. End with a summary: what differed from the spec in the old frontend and how you fixed it, what you built, how to try it locally, and any assumptions. If something is ambiguous, choose the simplest option that fits AGENTS.md and list it.

Read AGENTS.md first and follow it. Phase 2 is in the repo. This is a fix-up round (phase 2b) with four tasks. Work through them in order, commit each task separately, and update AGENTS.md, README.md and docs/ where they are affected.

## Task 1: Date-first time selection that matches the chosen length

Problem: the booking form lists every 15-minute start time for all dates at once, even when the length is 30 or 45 minutes, and repeats the location on every tile. It is long, cluttered and hard to scan.

New flow in the booking form: Rådgiver → Kategori → Lengde → **Dato** → **Tid**.

### 1.1 Slot generation (`src/lib/availability.ts`)

- Merge adjacent and overlapping availability windows for an advisor first.
- Offered start times are aligned to the selected length: `windowStart + n × durationMinutes` (15, 30 or 45 minutes). Only offer a start time when the whole appointment fits inside the window and does not overlap any `bookingSlot` of that advisor. Never offer past times.
- Examples: a 09:00–12:00 window gives 09:00, 09:30, 10:00, ... for 30 min, and 09:00, 09:45, 10:30, 11:15 for 45 min.
- `POST /api/bookings` keeps its existing server-side validation: any start on the 15-minute grid that is free and inside a window is accepted. Alignment is only about what we offer, not what we allow.
- Group results by date in `Europe/Oslo` (be careful around DST), and include the location per start time.

### 1.2 Date selection UI

- A date strip showing 7 days at a time, with "Forrige uke" and "Neste uke" buttons. On mobile it also scrolls horizontally.
- Each day shows weekday and date (for example "man. 14. des.") and the number of free times ("5 ledige tider"). Days without free times are disabled and visually muted, with the state also conveyed by text, not only color.
- Implement the days as a radio group (real radio inputs inside labels, styled as buttons) so keyboard and screen readers work. Visible focus ring.
- Preselect the first date with free times. Changing advisor or length resets the selection.

### 1.3 Time selection UI

- Show only the times for the selected date, as compact chips ("kl. 09:30") in a responsive grid. Real radio inputs, visually hidden, with a clear selected state (a check icon plus a border, not color alone) and a visible focus ring. No radio circles on every tile.
- Show the location once above the grid ("Sted: Hamar – Storgata 10"). Only if the locations differ within the same day, group the chips under a small heading per location.
- Show a summary line below the grid: "Valgt: man. 14. des. kl. 09:00–09:30, Hamar – Storgata 10".
- Empty state: "Ingen ledige tider for valgt lengde. Prøv en annen lengde eller rådgiver."

### 1.4 Data fetching

- Fetch availability once per advisor and length for the whole horizon (30 days) and keep it in component state, for example in a `Map` keyed by `advisorId:duration`. Switching dates must not trigger a new fetch.
- Use `AbortController` so quick changes cannot show stale results. Show a skeleton while loading.

### 1.5 Tests

Alignment for 15/30/45, no overlap with booked slots, windows that do not fit are excluded, grouping by Oslo date across DST changes, and days without times are disabled.

## Task 2: Search and filtering with client state, not URL queries

Problem: search and filters on the resource page change the URL and reload the page, which feels clunky.

- `/ressurser`: the server component loads all active resources and topics once and passes them to a client component (for example `ResourceBrowser`). Search text and the selected topic live in `useState`. Filter with `useMemo` (use `useDeferredValue` for the search text). Results update instantly, and the search field keeps focus.
- Remove the `q` and `tema` URL parameter handling from the page. Do not use `router.push`, `router.replace` or `<Link>` for filtering. The topic filters are buttons with `aria-pressed`.
- Announce the result count in an `aria-live="polite"` region ("12 ressurser"). Keep "Nullstill filter" (a button) and the empty state.
- Apply the same rule to every list and table built later (advisor "Mine timer", admin lists): search, sort and filter live in client state and the page URL never changes for these controls. For small lists, load everything once and filter on the client. For larger data, call an API route with `fetch` (query parameters in fetch calls are fine), debounce the search input by about 250 ms, use `AbortController`, and keep the previous results visible while loading.
- Add this rule to AGENTS.md.

## Task 3: Send login codes directly, not through the database

- In the Better Auth `emailOTP` plugin, send the code through Nodemailer directly inside `sendVerificationOTP`. Do NOT write login-code emails to `emailOutbox`: that would store login codes in the database in plain text.
- Do not `await` the send inside the callback, to avoid timing differences that leak whether an address exists (check the current Better Auth docs for the recommended pattern). Call it without await and attach `.catch` that logs the error without logging the code.
- Create a single pooled Nodemailer transporter once in `src/lib/mail.ts` (`pool: true`) with connection and greeting timeouts, so SMTP problems fail fast.
- Only send codes to addresses that exist as users, and respond identically for unknown addresses.
- Add stricter rate limiting on the send-code path (for example 3 per minute per IP and per email) using Better Auth's rate limit settings.
- Keep the development fallback: when `NODE_ENV !== "production"`, log the code to the console.
- `emailOutbox` is now only for booking emails (confirmation, reminder, locationChanged, cancelled, changed), which still need retries. Update the comment on `bookingId` in the schema and in `docs/database.md` accordingly.
- Optional improvement: after the booking transaction commits, try to send the confirmation email right away in the background and mark its outbox row as sent on success. If it fails, the outbox row stays pending for the cron retry.

## Task 4: Create the first admin user

- Add `scripts/createAdmin.ts` and an npm script `admin:create`. Input: `ADMIN_EMAIL` and `ADMIN_NAME` from environment variables or command-line arguments.
- It inserts a `user` with `role = 'admin'` and `emailVerified = true`, or promotes the user if the email already exists. It is idempotent, validates the email format, and prints what it did. No password and no account row are needed because login uses email codes.
- The development seed (placeholder users with `@example.test` addresses) must only run when `NODE_ENV !== "production"`. Add that guard.
- Document in README.md how to create the first admin locally and on the server, and how to log in (`/logg-inn`, then the code arrives by email).

## Working method

Small commits with clear English messages, one per task. Run lint, type-check and tests before finishing. Finish with a short summary of what changed and any assumptions.

Read AGENTS.md first and follow it. Phases 1, 2 and 2b are in the repo. This is phase 3: managing an existing booking. Commit each part separately and keep README.md and docs/ up to date.

## Goal

A student who has booked can open the personal link from the confirmation, see the booking, add it to their calendar, change it to another time, or cancel it. All text is Norwegian bokmål.

## Part A: Schema additions (new migration, update docs/database.md in the same commit)

- `booking.replacesBookingId`: nullable FK to `booking`. Set on a new booking that replaces an old one, for traceability.
- `booking.sequence`: integer, default 0. Used as the `SEQUENCE` in calendar files. Increment it on every change that affects the calendar entry (cancel, change, location change).
- Add `skipped` to the allowed values of `emailOutbox.status` (used when an unsent email is no longer relevant).

## Part B: Booking management service (`src/lib/bookingService.ts`)

Keep the logic here. Route handlers stay thin.

### B1. Lookup

`getBookingByToken(token)`:

- Hash the token with SHA-256 and look it up by `manageTokenHash`. Return `null` if not found, and respond identically for unknown tokens (a plain 404, no hints).
- Return a view model: booking, advisor (display name and title), category, location (read live from the location record, so later location changes show), and a derived display state:
  - `upcoming`: status `booked` and in the future
  - `locked`: `booked`, but now is within `CANCEL_DEADLINE_HOURS` of the start (default 2, from the environment). Changing and cancelling are not allowed. Show contact information instead.
  - `cancelled`: `cancelledByStudent` or `cancelledByAdvisor`
  - `replaced`: cancelled with a newer booking whose `replacesBookingId` points to it
  - `completed`: `booked` but ended in the past (show as completed, do not require a status update)
- The token stays valid until 7 days after the end time. After that treat it as not found.

### B2. Cancel

`cancelBookingByToken(token, reason?)`:

- One transaction. Lock the booking row (`SELECT ... FOR UPDATE`).
- Only allowed when the state is `upcoming`. Otherwise return a clear error code (`tooLate`, `alreadyCancelled`, `notFound`).
- Set `status = cancelledByStudent`, `cancelledAt`, `cancelReason` (max 500 characters), and increment `sequence`.
- Delete the booking's `bookingSlot` rows so the time becomes free again.
- Set unsent `emailOutbox` rows for this booking (reminders) to `skipped`.
- Insert `cancelled` emails in `emailOutbox`: one to the student and one to the advisor (the advisor's `user.email`).
- Write an `auditLog` row.
- Idempotent: cancelling an already cancelled booking returns `alreadyCancelled` without side effects. Two concurrent cancels result in exactly one cancellation.

### B3. Change (replace)

Extend `POST /api/bookings` to accept an optional `replaces` token.

- One transaction: validate the old booking (found by token hash, state `upcoming`, not locked), **first** cancel the old booking and free its slots, **then** create the new booking with its slots. The order matters: the student may pick a time that overlaps the old one.
- If the new time is taken or invalid, roll back everything. The old booking stays untouched.
- The new booking gets `replacesBookingId`. The old one gets `cancelReason = "Endret til ny tid"`, status `cancelledByStudent`, and `sequence` incremented.
- Emails: one `changed` email to the student (with the new time and the new link) and one to the advisor. Do not send a separate `cancelled` email for a change. Create a new `reminder` row for the new booking and skip the old one.
- `GET /api/bookings/[token]/prefill`: returns advisorId, categoryId, durationMinutes, studentName, studentEmail and reason for a booking in state `upcoming`. Used to prefill the form.

## Part C: Confirmation page `/time/[token]` (replace the placeholder)

- Server component loads the view model. Unknown tokens call `notFound()`. Headers: `Cache-Control: no-store`, `noindex`, `Referrer-Policy: no-referrer`.
- Layout as in the wireframe: narrow column (max about 680px), status banner, `h1` "Din time hos {rådgiver}", details box (Tid, Lengde, Rådgiver, Kategori, Sted, Grunn), button row. Times in `Europe/Oslo` with `nb-NO`.
- States:
  - `upcoming`: green banner (dark green, white text) with "Timen din er booket." only when `?ny=1`. Buttons: "Legg til i kalender", "Endre time", "Avbestill time". A hint: "Du kan endre eller avbestille frem til {CANCEL_DEADLINE_HOURS} timer før."
  - `locked`: neutral banner "Det er for sent å endre eller avbestille her. Kontakt skolen på telefon 62 54 42 00." Only "Legg til i kalender" is enabled.
  - `cancelled`: banner "Timen er avbestilt." plus a "Bestill ny time" link to `/#bestill`. No calendar button.
  - `replaced`: banner "Denne timen er endret til en ny tid. Sjekk e-posten din for den nye lenken."
  - `completed`: "Denne timen er gjennomført." No action buttons.
- **Cancel dialog:** Designsystemet Dialog, with focus trap, Esc to close, focus returned to the trigger button, title "Avbestill time?", an optional "Årsak" textarea, and buttons "Avbryt" and "Avbestill". Cancelling calls `POST /api/bookings/[token]/cancel` with `fetch`. The page updates through component state to the `cancelled` view, with the banner in an element with `role="status"`. No page reload and no URL change (see the state-over-URL rule in AGENTS.md).
- **"Endre time":** a link to `/?erstatter=[token]#bestill`.

## Part D: Change mode in the booking form

- When `erstatter` is present, fetch the prefill data and fill in advisor, category, length, name, e-post and reason. Show a banner above the form: "Du endrer en eksisterende time. Den gamle timen avbestilles først når den nye er lagret." with a "Avbryt endring" button that clears change mode (state only).
- The form submits `replaces` with the token. On success redirect to the new `/time/[newToken]?ny=1`. On `slotTaken`, show the message, reload times, and keep the old booking.
- If the token is invalid, locked or already cancelled, show an error message and fall back to the normal form.

## Part E: Calendar file

- `src/lib/ics.ts` with a function that builds an `.ics` for one booking, using the `ics` library. It will be reused later by the advisor export and by emails.
- `GET /api/bookings/[token]/calendar.ics`: content type `text/calendar; charset=utf-8`, `Content-Disposition: attachment; filename="veiledning.ics"`, `Cache-Control: no-store`.
- Contents: `UID` = `booking-{id}@` plus the host from `APP_BASE_URL`, `SEQUENCE` = `booking.sequence`, start and end in UTC, `SUMMARY` "Veiledning hos {rådgiver}", `LOCATION`, `DESCRIPTION` with category, reason and the link to `/time/[token]`, and a 1-hour reminder (`VALARM`). For cancelled bookings produce `METHOD:CANCEL` and `STATUS:CANCELLED`.

## Part F: Email templates (`src/lib/emailTemplates.ts`)

- Norwegian HTML and plain text versions for `confirmation`, `changed`, `cancelled`, `reminder` and `locationChanged`. Simple, accessible HTML (semantic markup, sufficient contrast, the school's colors, no remote images).
- Contents: time, length, advisor, category, location, reason, a button/link "Se, endre eller avbestill" to `{APP_BASE_URL}/time/[token]`, and the contact phone. Include a small line: "Dette er en prototype laget som skoleoppgave."
- **Token and the outbox:** the plain token only exists at the moment of booking. Therefore render the full email bodies (including the link) when the outbox rows are created and store them in `bodyHtml` and `bodyText`. Never store the plain token anywhere else. Document this tradeoff in `docs/database.md`: bodies with links exist only while an email is pending, and they must be cleared (set to `NULL`) as soon as the email is sent (phase 4 does the sending and the clearing).
- Replace any placeholder bodies from phase 2 with these templates. Attach the `.ics` from Part E to `confirmation` and `changed` emails when sending is implemented (phase 4). For now just store what is needed to build it.

## Part G: Tests

- Token: lookup by hash, unknown token, expired token (after 7 days).
- Cancel: frees slots, idempotent, two concurrent cancels give exactly one success, locked state refused, reminder emails skipped, cancel emails queued.
- Change: success cancels old and creates new in one transaction, overlapping time allowed, failing new time leaves the old booking untouched, `replacesBookingId` set, only one `changed` email per recipient.
- `.ics`: snapshot of fields, `SEQUENCE`, `METHOD:CANCEL` for cancelled bookings.
- Page and dialog: states render correctly, the dialog traps focus and closes with Esc.

## Constraints

- No cron endpoints, no actual email sending, no advisor or admin features (later phases).
- No new dependencies without a stated reason (`ics` is already approved).
- Follow the language, naming and client-state rules in AGENTS.md. Update `docs/database.md` and `docs/api.md`.

## Working method

Small commits with clear English messages. Run lint, type-check and tests before finishing. End with a summary of what you built, how to try cancel and change locally (including how to get a token during development), and any assumptions.

Read AGENTS.md first and follow it. Phases 1 to 3 are in the repo. This is phase 4: sending email reliably and the scheduled jobs. Commit each part separately. Update README.md, `.env.example`, docs/database.md and docs/api.md as you go. All email text is Norwegian bokmål.

## Part A: Design correction and migration

Problem: later emails (reminders, location changes) need the booking's personal link, but only a hash of the token is stored. Fix:

- Add `booking.manageTokenEnc` (text, nullable). Store the token encrypted with AES-256-GCM using the key `TOKEN_ENCRYPTION_KEY` (32 random bytes, base64). Implement `src/lib/tokenCrypto.ts` (`encryptToken`, `decryptToken`, output as `iv.tag.cipher` in base64url). Set it when a booking is created. The hash stays the only thing used for lookups.
- Render emails **at send time**, not at creation. Remove `emailOutbox.subject`, `bodyHtml` and `bodyText` (no email text is stored). `emailOutbox` keeps: `id`, `bookingId`, `type`, `toEmail`, `status` (`pending`, `sending`, `sent`, `failed`, `skipped`), `attempts`, `lastError`, `sendAfter`, `claimedAt` (new), `sentAt`, `createdAt`.
- Change the unique constraint to `(bookingId, type, toEmail, sendAfter)`. The old one blocked sending the same type to both student and advisor.
- Make `auditLog.actorUserId` nullable (system actions).
- If a booking has no `manageTokenEnc` (old test data) or decryption fails, send the email without the personal link and say "Bruk lenken i bekreftelsen din."
- Update phase 3 code and templates accordingly: `renderEmail(type, context)` in `src/lib/emailTemplates.ts` returns `{ subject, html, text, attachments }` and builds the link with `buildManageUrl(booking)`.
- Use camelCase for all enum values everywhere (for example `locationOverride`, `cancelledByStudent`). Fix any leftovers.

## Part B: Outbox (`src/lib/outbox.ts`)

- `enqueueEmail({ bookingId, type, toEmail, sendAfter })` is idempotent (ignore duplicate-key errors).
- Reminder rule: when a booking is created, enqueue a `reminder` with `sendAfter = startAt − 24 hours` only if that moment is at least 1 hour in the future. Otherwise skip the reminder.
- `processOutbox({ limit = 20 })`:
  1. Atomically claim rows: set `status = 'sending'` and `claimedAt = now` for rows with `status = 'pending'` and `sendAfter <= now`, ordered by `sendAfter`, limited. Also reclaim `sending` rows whose `claimedAt` is older than 10 minutes. Two overlapping runs must never send the same row.
  2. For each row load the booking, then:
     - `reminder`: mark `skipped` if the booking is not `booked` or has already started.
     - Student emails other than `cancelled`/`changed`: mark `skipped` if the booking is cancelled.
     - Render, send through the shared Nodemailer transporter, mark `sent` with `sentAt`. For a `reminder`, also set `booking.reminderSentAt`.
     - Attach the `.ics` from `src/lib/ics.ts` to `confirmation` and `changed` emails. For `cancelled` use `METHOD:CANCEL`.
  3. On error: increment `attempts`, store `lastError` (never include personal data or tokens), and reschedule with backoff (2, 10, 30 and 120 minutes). After 5 attempts set `failed`.
  4. On SMTP authentication errors or Gmail daily-limit errors, stop the run, put the claimed rows back to `pending` without consuming an attempt, and log once.
- Best-effort immediate send: after a booking, cancel or change transaction commits, call `processOutbox` for the new rows in the background without awaiting (catch and log errors). The cron job remains the safety net.

## Part C: Cron endpoints

Shared guard `requireCronSecret(request)` in `src/lib/cronAuth.ts`:

- Compare `x-cron-secret` with `CRON_SECRET` using `crypto.timingSafeEqual`. Reject missing or wrong secrets with 404, and reject any request that carries an `x-forwarded-for` header (these only ever come from localhost without the proxy).

Routes (all `POST` unless stated, `Cache-Control: no-store`, JSON result with counts only):

- `/api/cron/send-outbox`: runs `processOutbox`.
- `/api/cron/queue-reminders`: safety net. For `booked` bookings starting within the next 24 hours that were created at least 25 hours before their start, have `reminderSentAt` empty and have no `reminder` outbox row, enqueue a reminder with `sendAfter = now`.
- `/api/cron/cleanup`: delete bookings that ended more than `RETENTION_MONTHS` ago (default 12, cascade removes slots and outbox rows); delete `sent`, `skipped` and `failed` outbox rows older than 30 days; delete expired sessions and verification rows. Write one `auditLog` row with the counts (`actorUserId` null).
- `GET /api/health`: public, `SELECT 1`, returns `{ "status": "ok" }` or 503. No versions or details.

## Part D: Environment and operations

- Add `TOKEN_ENCRYPTION_KEY` and `RETENTION_MONTHS` to `.env.example` and README (with how to generate the key: `openssl rand -base64 32`).
- Create `docs/operations.md` describing the cron jobs, what each does and how often: send-outbox every minute, queue-reminders every 5 minutes, cleanup weekly, plus the nightly database backup done on the server. No secrets in the file.

## Tests

- Outbox: idempotent enqueue; two concurrent `processOutbox` runs send each row exactly once; reclaim of stuck rows; backoff and `failed` after 5 attempts; a cancelled booking skips its reminder; `reminderSentAt` set on success; SMTP auth error aborts and keeps rows pending.
- Reminder rule: booking less than 25 hours ahead creates no reminder row.
- Token crypto: round trip, tampering detected, missing key fails loudly at startup in production.
- Cron guard: wrong secret, missing secret and `x-forwarded-for` are rejected. Cleanup deletes only what it should.
- Email rendering: every type, with and without a personal link.

## Constraints

- No advisor or admin features (later phases). No new dependencies.
- Follow AGENTS.md. Use a mocked transporter in tests.

## Working method

Small commits with clear English messages. Run lint, type-check and tests. End with a summary, including how to run each cron endpoint locally (with a sample `curl`) and any assumptions.
