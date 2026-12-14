# Tekniske opplysninger

Dette er ikke en rapporten, bare
opplysninger om prosjektet.

## 1. Krav og hvor de er løst

| Krav                                     | Løsning                                                       | Fil                                                                     | Rute             |
| ---------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------- |
| Forside med informasjon                  | Hero, steg, hjelpekort, rådgiverkort, bestilling, kontakt     | `src/app/page.tsx`                                                      | `/`              |
| Ressursside                              | Søk og temafilter over kuraterte lenker                       | `src/app/ressurser/page.tsx`, `src/components/ResourceBrowser.tsx`      | `/ressurser`     |
| Responsivt design                        | Mobil først, kort som ruller, tabeller blir kort              | `src/app/globals.css`                                                   | Alle             |
| Skolens farger og logo                   | Innlandet-tema og `BrandLogo`                                 | `src/styles/theme.css`, `src/components/BrandLogo.tsx`, `public/brand/` | Alle             |
| Bestillingsskjema                        | Rådgiver, kategori, lengde, dato, tid, elevdata               | `src/components/BookingForm.tsx`                                        | `/` (`#bestill`) |
| Lagret og vist på egen side              | Personlig lenke med token                                     | `src/app/time/[token]/page.tsx`                                         | `/time/[token]`  |
| Hosting på Ubuntu                        | nginx, systemd, cron, deploy                                  | `docs/deployment.md`, `scripts/deploy.sh`                               | –                |
| GitHub                                   | CI med lint, typer, tester, bygg og e2e                       | `.github/workflows/ci.yml`                                              | –                |
| Datamodell                               | 17 tabeller i Drizzle                                         | `src/db/schema.ts`, `docs/database.md`                                  | –                |
| Utfordring: full CRUD                    | Alt kan opprettes, leses, endres og slettes eller deaktiveres | `src/app/admin/*`, `src/app/api/admin/*`                                | `/admin/*`       |
| Utfordring: velg rådgiver eller kategori | Valgfri rådgiver og kategori i skjemaet                       | `src/components/BookingForm.tsx`                                        | `/`              |
| Utfordring: innlogging                   | E-post og engangskode for rådgivere og admin                  | `src/lib/auth.ts`, `src/app/logg-inn/`                                  | `/logg-inn`      |
| Utfordring: søk og filter                | Klientfilter i ressurser, timer og adminlister                | `src/lib/advisorBookings.ts`, `src/lib/adminBookings.ts`                | Flere            |

## 2. CRUD for timeforespørsler

| Operasjon       | Rute og side                                                                                            | Hvem                                            |
| --------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Create          | `POST /api/bookings` fra `/` (`#bestill`)                                                               | Alle (offentlig, uten innlogging)               |
| Read            | `GET /api/bookings/[token]/prefill`, `/time/[token]`                                                    | Elev med den personlige lenken                  |
| Read            | `GET /api/bookings/[token]/calendar.ics`                                                                | Elev med lenken                                 |
| Read            | `GET /api/advisor/bookings`, `/radgiver`, `GET /api/advisor/bookings.ics`                               | Rådgiver, egne timer                            |
| Read            | `GET /api/admin/bookings`, `/admin/timer`                                                               | Administrator, alle timer                       |
| Update (change) | `POST /api/bookings` med `replacesToken` fra `/?erstatter=<token>`, `POST /api/bookings/[token]/cancel` | Elev med lenken                                 |
| Update          | `POST /api/advisor/bookings/[id]/cancel`, `.../remind`, `.../status`                                    | Rådgiver, egne timer                            |
| Update          | `POST /api/admin/bookings/[id]/cancel`, `.../status`                                                    | Administrator                                   |
| Delete          | `DELETE /api/admin/bookings/[id]`                                                                       | Administrator, bare avsluttede eller avbestilte |

Eleven kan ikke slette en time fysisk. Avbestilling setter status og frigjør
slots, og administrator kan slette raden permanent etterpå.

## 3. Kjente begrensninger og avvik fra planen

- **Innlogging:** e-post og engangskode i stedet for Feide. Bedre Auth er valgt
  fordi det virker uten identitetsleverandørens avtaler.
- **E-post:** Gmail SMTP med App Password, ikke en egen e-posttjeneste. Alt
  bookingrelatert går via `emailOutbox`.
- **Token:** den personlige lenken lagres som SHA-256-hash for oppslag og som
  kryptert kopi (AES-256-GCM) for påminnelser og stedsendringer. Klarteksten
  finnes bare i lenken og i e-posten.
- **Lagringstid:** timer beholdes i 12 måneder som standard (`RETENTION_MONTHS`)
  og ryddes av cron.
- **Stedssynk:** når en regel, et unntak eller et sted endres, oppdateres
  fremtidige bookinger med nytt sted, økt `sequence` og én `locationChanged`
  e-post. Dette var ikke med i den første planen.
- **Avbestillingsfrist:** eleven kan endre og avbestille til
  `CANCEL_DEADLINE_HOURS` (standard 24) før timen.
- **Ikke implementert:** Feide, ekte SMS, vedlegg eller opplastinger fra eleven,
  flerspråklig grensesnitt, drag-and-drop for sortering, og admin-funksjoner
  utover det som er beskrevet i fase 6.

## 4. Sikkerhet og tilgjengelighet som er gjort

Sikkerhet:

- Rollesjekk på serveren i sider og API (`requireRole`,
  `requireAdvisorRequest`, `requireAdminRequest`), med rådgiver- og adminraden
  utledet fra sesjonen.
- SHA-256-hash for tokenoppslag, AES-256-GCM for den lagrede kopien
  (`src/lib/tokenCrypto.ts`).
- Dobbeltbooking hindres av primærnøkkelen på `bookingSlot`.
- E-post via utkø med `SKIP LOCKED`, retry og hemmelighetsjakt.
- Cronruter krever `x-cron-secret` og loopback-adresse (`src/lib/cronAuth.ts`).
- Rate limit på engangskoder (`src/lib/otpRateLimit.ts`).
- Ingen personopplysninger i logger eller `lastError`.
- Sikkerhetsheadere og nonce-basert CSP i `next.config.ts` og `src/proxy.ts`.
- Zod-validering av all input, inkludert rute- og søkeparametre.
- `noindex`, `no-store` og `Referrer-Policy` på skjermede sider.
- Produksjonsoppstart sjekker påkrevde miljøvariabler (`src/lib/env.ts`,
  `src/instrumentation.ts`).

Tilgjengelighet:

- `lang="nb"`, ett `h1` per side og logisk overskriftsrekkefølge.
- Landemerker, hopp-til-innhold og hopp-til-meny.
- Synlig fokus, dialogen er nettleserens `<dialog>` med fokusfelle, Esc og
  fokus tilbake.
- Skjemafelt med ledetekst, feiloppsummering og feil ved feltet.
- `aria-live` for resultattelling og status, `aria-sort` på sorterbare
  kolonner, `aria-pressed` på filterknapper.
- Status vises med tekst og ikon, ikke bare farge.
- Kontrast: mørkegrønn `#005850` på hvit er 8,36:1, hvit på den er 8,36:1.
  `#009d4f` er 3,54:1 og brukes bare til stor tekst og grafikk.
- Automatisk axe-test av de offentlige sidene i desktop og mobil
  (`e2e/accessibility.spec.ts`), med egne manuelle sjekker i
  `docs/accessibility.md`.

## 5. Problemer funnet under testing og hvordan de ble løst

| Problem                                                                              | Løsning                                                                     |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `next build` feilet ved prerendering av `/admin/timer` på `Date.now()`               | Siden kaller `await connection()` før den leser tid                         |
| Hvit tekst på `#009d4f` ga axe-feil `color-contrast` (3,54:1)                        | Handlingsknappen og fylte flater bruker `#005850`                           |
| Lenker i løpende tekst ble markert som `link-in-text-block`                          | Alle lenker i tekst understrekes                                            |
| CSP blokkerte React i utviklingsmodus (`eval`)                                       | `'unsafe-eval'` legges bare til når `NODE_ENV !== "production"`             |
| Engangskode ble sendt inne i forespørselen, så svartiden avslørte om adressen fantes | Sendingen kjøres uten `await` med feillogging uten koden                    |
| Dobbeltbooking ved samtidige bestillinger                                            | Transaksjon med `bookingSlot`-primærnøkkel og duplikatnøkkel som feilsignal |
| To overlappende køkjøringer sendte samme e-post                                      | `SELECT … FOR UPDATE SKIP LOCKED` i `claimRows`                             |
| Gammel e-post ble sendt etter avbestilling                                           | Ventende påminnelser merkes `skipped` i samme transaksjon                   |
| Seed-en lagde overlappende timer under utvikling                                     | Seed-en sjekker invarianter og feiler før den lagrer                        |

Detaljerte testresultater står i `docs/testing.md`.

## 6. Forslag til forbedringer i en produksjonsversjon

- Feide eller en annen skoleidentitet for pålogging, med roller fra katalogen.
- En ekte e-posttjeneste (ikke en Gmail-konto) med domeneautentisering,
  bounce-håndtering og overvåking av levering.
- Fullt adminområde for alt innhold, med import og eksport av rådgivere.
- Flerspråklig grensesnitt (norsk og engelsk) og bedre skjermlesertesting.
- Observability: strukturerte logger, metrikker og varsling når e-postkøen
  stopper eller helsesjekken feiler.
- Automatisk gjenopprettingstest av sikkerhetskopier.
- Flere E2E-flyter: bestilling, avbestilling, endring, rådgiver med engangskode
  og adminlistene.
- Programvareoppdateringer og `npm audit` i CI, med et vedlikeholdsvindu.
