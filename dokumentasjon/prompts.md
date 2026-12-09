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
