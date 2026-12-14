# Rådgivertime

[![CI](https://github.com/OWNER/raadgiver/actions/workflows/ci.yml/badge.svg)](https://github.com/OWNER/raadgiver/actions/workflows/ci.yml)

<!-- Bytt OWNER med GitHub-brukeren eller organisasjonen når repoet er publisert. -->

Timebestilling for utdannings- og yrkesrådgivere ved Hamar katedralskole.
Nettsiden er en prototype laget som skoleoppgave, ikke den offisielle nettsiden
til skolen.

Elever kan bestille en ledig tid uten å logge inn, og får en personlig lenke til
timen. Rådgivere og administratorer logger inn med e-post og engangskode.

## refleksjon

[hoved dokumentasjon](/dokumentasjon/reflekjson.md)

## Teknologistabel

| Del        | Teknologi                                                                              |
| ---------- | -------------------------------------------------------------------------------------- |
| Rammeverk  | Next.js 16 (App Router), React, TypeScript                                             |
| Styling    | Designsystemet (`@digdir/designsystemet-react` og `-css`) med Innlandet-tema, egen CSS |
| Database   | MariaDB med Drizzle ORM og SQL-migreringer                                             |
| Innlogging | Better Auth med `emailOTP`-pluginen                                                    |
| Validering | Zod                                                                                    |
| E-post     | Nodemailer mot Gmail SMTP, med egen utkø                                               |
| Kalender   | `ics`                                                                                  |
| Ikoner     | `iconoir-react`                                                                        |
| Tester     | `node:test`, Playwright og `@axe-core/playwright`                                      |
| Drift      | Ubuntu, nginx med HTTPS, systemd og cron                                               |

## Krav

- Node.js 22 eller nyere
- MariaDB 10.6+ eller MySQL 8+
- En Gmail-konto med App Password for å sende e-post

## Kom i gang

```bash
npm install
cp .env.example .env.local
```

Fyll inn `.env.local`, opprett en tom database, og kjør:

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

Åpne http://localhost:3000.

### Miljøvariabler

| Variabel                | Bruk                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| `APP_BASE_URL`          | Offentlig base-URL, brukes i lenker                                                              |
| `BETTER_AUTH_URL`       | Base-URL for Better Auth                                                                         |
| `BETTER_AUTH_SECRET`    | Hemmelighet for sesjoner og engangskoder                                                         |
| `DATABASE_URL`          | `mysql://bruker:passord@vert:3306/database`                                                      |
| `GMAIL_USER`            | Gmail-adressen som sender e-post                                                                 |
| `GMAIL_APP_PASSWORD`    | App Password for Gmail                                                                           |
| `CRON_SECRET`           | Delt hemmelighet for `/api/cron/*`                                                               |
| `TOKEN_ENCRYPTION_KEY`  | 32 tilfeldige byte, base64 (`openssl rand -base64 32`), krypterer den personlige lenken i e-post |
| `RETENTION_MONTHS`      | Antall måneder timer beholdes før opprydding, standard 12                                        |
| `CANCEL_DEADLINE_HOURS` | Timer før timen når endring stenger                                                              |

Hvis en lokal MariaDB-bruker bruker `caching_sha2_password` uten TLS, kan du legge
til `?allowPublicKeyRetrieval=true` i `DATABASE_URL` lokalt. Appen tillater dette
automatisk utenfor produksjon. Bruk TLS med gyldig sertifikat i produksjon.

### Testkontoer fra seed

Seed-skriptet lager seks kontoer. Det finnes ingen offentlig registrering. Logg
inn på `/logg-inn` med en engangskode. I utvikling skrives koden ut i
terminalen, og e-post sendes bare når Gmail-innstillingene er satt.

| E-post                   | Rolle    |
| ------------------------ | -------- |
| `admin@example.test`     | admin    |
| `thomas@example.test`    | rådgiver |
| `liv@example.test`       | rådgiver |
| `marit@example.test`     | rådgiver |
| `margrethe@example.test` | rådgiver |
| `guro@example.test`      | rådgiver |

Skriptet lager også:

- fem kategorier der hver rådgiver tilbyr tre eller fire ulike, to steder,
  13 faste tider og sju unntak (helt stengt dag, delvis stengt, ekstra tid,
  annet sted hele dagen og «Planleggingsdag»), både historisk og fremover
- 65 timer med elevadresser på `@seed.example.test`: 20 gjennomført,
  3 ikke møtt, 13 avbestilt (9 av elev, 4 av rådgiver), 29 kommende, inkludert
  tre erstattede par, én time i dag og én inne i avbestillingsfristen
- e-postkø som speiler historikken (bekreftelse, påminnelse, avbestilling,
  endring, stedsendring) med både sendte, ventende, hoppede og en feilet rad
- revisjonslogg for avbestillinger, statusendringer, erstatninger og
  adminhandlinger
- sju ressurstemaer og fjorten ressurser

Alle datoer er relative til når skriptet kjøres, og tilfeldighetene er en fast
seedet generator, så innholdet er gjenkjennelig fra gang til gang. Skriptet
verifiserer at timer ikke overlapper, at booked/completed har riktig antall
slots og at avbestilte ikke har noen, og skriver ut fire fungerende
administrasjonslenker til slutt.

`npm run db:seed` kan kjøres så mange ganger du vil: tidligere seedede bestillinger
(e-post på `seed.example.test`) slettes og lages på nytt, mens annen data
oppdateres. Det er slik du nullstiller utviklingsdataene. Skriptet nekter å kjøre
når `NODE_ENV` er `production`.

### Første administrator

Testkontoene over finnes bare i utvikling. I produksjon oppretter du den første
administratoren med skriptet:

```bash
npm run admin:create -- fornavn.etternavn@example.com "Fornavn Etternavn"
```

Du kan også bruke miljøvariabler:

```bash
ADMIN_EMAIL=fornavn.etternavn@example.com ADMIN_NAME="Fornavn Etternavn" npm run admin:create
```

Skriptet lager en bruker med rollen `admin` og verifisert e-post, uten passord
eller `account`-rad. Hvis adressen allerede finnes, blir den eksisterende brukeren
gjort til admin i stedet, så skriptet kan kjøres om igjen uten duplikater.
Administratoren logger inn på `/logg-inn` med e-post og engangskode. Koden sendes
til adressen når Gmail-innstillingene er satt; i utvikling skrives den også ut i
terminalen.

På serveren kjøres skriptet fra prosjektmappen, med samme miljø som appen:

```bash
cd /var/www/raadgiver
NODE_ENV=production npm run admin:create -- fornavn.etternavn@example.com "Fornavn Etternavn"
```

## Skript

```bash
npm run dev          # start utviklingsserveren
npm run build        # produksjonsbygg
npm run start        # kjør produksjonsbygget
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm test             # node:test via tsx
npm run test:db      # databasetester for avbestilling og endring
npm run test:e2e     # Playwright: røyk- og axe-tester (krever seedet database)
npm run db:generate  # lag en migrering fra skjemaet
npm run db:migrate   # kjør migreringer
npm run db:seed      # legg inn utviklingsdata
npm run admin:create # opprett eller oppgrader en administrator
npm run docs:check-schema # sjekk at docs/database.md dekker skjemaet
```

## Testing

```bash
npm test             # enhetstester
npm run test:db      # databasetester (TEST_DATABASE_URL)
npm run test:e2e     # Playwright og axe (krever seedet database)
```

Enhetstestene dekker tilgjengelighetsberegning med sommertid, validering,
tokenhashing, e-postmaler og klientfiltrering. Databasetestene dekker
bestilling, endring, avbestilling, e-postkøen og stedssynk. E2E-testene åpner de
offentlige sidene og feiler på alvorlige axe-brudd. Detaljer og siste resultater
står i [Testing](docs/testing.md).

## Distribusjon

Appen kjører på en Ubuntu-server med nginx, systemd og MariaDB, og oppdateres
med `scripts/deploy.sh`. Se [Deployment](docs/deployment.md) og
[Drift](docs/operations.md).

## Prøv avbestilling og endring lokalt

Den personlige lenken inneholder et token som bare finnes i klartekst i det
øyeblikket timen opprettes. Databasen lagrer bare SHA-256-hashen, så du kan ikke
hente lenken fra databasen i ettertid.

1. Bestill en time på forsiden. Nettleseren går til `/time/<token>?ny=1`.
2. Kopier adressen og åpne den uten `?ny=1`. Da ser du timen uten
   bekreftelsesbanneret.
3. «Endre time» går til `/?erstatter=<token>#bestill`. Skjemaet fylles ut fra den
   gamle timen, og den nye tiden lagres i én transaksjon.
4. «Avbestill time» åpner dialogen. Etter avbestilling bytter siden til
   avbestilt-tilstanden uten omlasting.
5. For å se den låste tilstanden, sett `CANCEL_DEADLINE_HOURS` høyere enn tiden
   frem til timen starter, eller lag en bestilling som starter om under to timer.
   «Legg til i kalender» laster ned `veiledning.ics`.

Mister du lenken, lager du bare en ny bestilling. Bekreftelsen sendes fra
`emailOutbox` av en cron-jobb, eller rett etter at bestillingen er lagret. Uten
Gmail-innstillinger skrives e-posten til terminalen i utvikling.

## Struktur

```
src/
  app/            sider og API-ruter
  components/     delte UI-komponenter
  db/             Drizzle-skjema og migreringer
  lib/            forretningslogikk: auth, db, tid, token, tilgjengelighet,
                  booking, ressurser
  styles/         tema basert på Designsystemet
docs/             database-, API-, design-, test- og driftsdokumentasjon
scripts/          seed, admin, deploy og server-skript
e2e/              Playwright-tester
```

## Arkitektur

- **App Router med serverkomponenter.** Sider henter data på serveren gjennom
  tjenestelaget i `src/lib/`, og klientkomponentene brukes bare der det trengs
  interaktivitet (skjemaer, filtre, dialoger).
- **Tynne ruter.** Route-handlers i `src/app/api/` validerer med Zod, sjekker
  rolle og kaller en tjeneste. Forretningsregler ligger i `src/lib/`, ikke i
  rutene.
- **Autorisasjon på serveren.** `requireRole` for sider og
  `requireAdvisorRequest`/`requireAdminRequest` for API. Rådgiver- og
  adminraden utledes alltid fra sesjonen.
- **Databasen er sannheten.** Opptatte 15-minuttersslots har sammensatt
  primærnøkkel, så dobbeltbooking avvises av databasen. Ledige tider beregnes,
  de lagres ikke.
- **E-post går gjennom en utkø.** En bestilling committer bookingen og
  e-postradene i samme transaksjon. En bakgrunnsjobb og cron sender dem med
  retry, slik at ingen e-post sendes midt i en åpen transaksjon.
- **Partial prerendering.** Sider som trenger sanntidsdata kaller `connection()`
  eller leser cookies, og får en statisk skall med dynamisk innhold.

## Hva som er bygget

- Forside med hero, steg, hjelpekort, rådgiverkort og bestillingsskjema.
- Bestillingsflyt: velg rådgiver, kategori og lengde, deretter dato og tid,
  fyll inn navn, e-post og en valgfri grunn, og få en personlig
  bekreftelsesside.
- `/ressurser` med søk og temafilter som filtrerer i nettleseren, uten at
  adressen endres.
- `/time/[token]` med personlig lenke. Eleven ser timen, laster ned en
  kalenderfil, endrer til en ny tid eller avbestiller med en valgfri årsak. Etter
  fristen vises kontaktinformasjon i stedet.
- Endringsmodus i bestillingsskjemaet (`/?erstatter=<token>#bestill`) fyller inn
  den gamle timen og bytter den ut i én transaksjon. Feiler den nye tiden, blir
  den gamle timen stående.
- Norske e-postmaler for bekreftelse, endring, avbestilling, påminnelse og
  stedsendring, rendret ved sending fra bookingraden.
- `/logg-inn` med e-post og engangskode, `/radgiver` og `/admin` med skall, og
  en lesbar liste over alle timer på `/admin/timer`.
- Rådgiverområdet `/radgiver/*` med sesjonsbasert tilgang, sidepanel og
  utlogging:
  - **Mine timer**: egne bookinger lastet ett sted, med søk, kategori-,
    status- og periodefilter, sorterbare kolonner og mobilkort. Rådgiveren kan
    avbestille med valgfri årsak, sende en ekstra påminnelse (maks én per time)
    og markere timen som gjennomført eller ikke møtt. Alle handlinger bekreftes
    i dialog og oppdaterer tabellen uten omlasting.
  - **Kalender**: nedlasting av `.ics` og et privat abonnementstoken som kan
    kopieres eller lages på nytt.
  - **Tilgjengelighet**: faste ukentlige tider og unntak per dag (stengt, ekstra
    tid eller annet sted), med forhåndsvisning av de neste 14 dagene. Endringer
    som berører fremtidige timer viser en advarsel der rådgiveren kan beholde
    eller avbestille dem.
  - **Kategorier**: velg hvilke kategorier du tilbyr, og opprett nye felles
    kategorier.
  - **Steder**: opprett og rediger felles steder. Deaktivering blokkeres når et
    sted fortsatt brukes, og endringer synkroniseres til fremtidige timer.
- Personvern og tilgjengelighet med innhold tilpasset prototypen.
- Adminområdet `/admin/*` med egen meny og oversiktstellinger:
  - **Timer**: alle bestillinger med søk, rådgiver-, kategori-, status- og
    periodefilter, sortering, avbestilling, statusmerking, permanent sletting
    med skrivebekreftelse og CSV-eksport (inneholder personopplysninger).
  - **Rådgivere**: opprett, rediger, endre innloggingsadresse, deaktivere eller
    aktivere (med valg om å beholde eller avbestille fremtidige timer) og
    sortere med opp/ned-knapper.
  - **Kategorier og steder**: full redigering av felles data, med beskyttelse
    mot å slette eller deaktivere noe som er i bruk.
  - **Ressurser**: temaer og lenker med samme validering som den offentlige
    siden, og umiddelbar oppdatering av `/ressurser`.
  - **Innhold**: rediger forsidetekstene, med innebygde standardtekster.
  - **Logg**: lesbar revisjonslogg med filter på handling og dato.

## Tekniske notater

- `src/proxy.ts` er Next.js 16-navnet på filen som før het middleware. Den gjør
  bare en optimistisk cookisjekk; ekte autorisasjon skjer i `requireRole` på
  serveren.
- Alle tidsstempler lagres i UTC. Visning bruker `Europe/Oslo` og `nb-NO`.
- `bookingSlot` har sammensatt primærnøkkel på `(advisorId, slotStart)`.
  Duplikatnøkkel er databasens garanti mot dobbeltbooking.
- Bestillingslenker bruker et tilfeldig token på 32 byte. Bare SHA-256-hashen
  lagres i `booking.manageTokenHash` og brukes til oppslag. Selve tokenet lagres
  kryptert (AES-256-GCM) i `booking.manageTokenEnc`, slik at påminnelser og
  stedsendringer kan bygge lenken når de sendes. Mangler nøkkelen eller lar
  verdien seg ikke dekryptere, sendes e-posten med teksten «Bruk lenken i
  bekreftelsen din.» i stedet.
- Bestillings-e-post sendes ikke i samme forespørsel som bestillingen. Den legges
  i `emailOutbox` som en rad med mottaker og type, og teksten rendres først når
  meldingen sendes. Ingenting personlig ligger i køen.
- `POST /api/cron/send-outbox` kjøres hvert minutt og sender due rader. En rad
  hentes med `SELECT … FOR UPDATE SKIP LOCKED`, så to overlappende kjøringer ikke
  sender samme melding. En krasjet kjøring etterlater en `sending`-rad som kan
  hentes på nytt etter ti minutter. Feilede sendinger prøves igjen etter 2, 10, 30
  og 120 minutter, og går til `failed` etter fem forsøk. SMTP-innlogging og
  Gmails dagskvote stopper hele kjøringen og lar radene stå `pending`.
- Etter en committet bestilling, endring eller avbestilling starter appen en
  bakgrunnssending. Cron-jobben er sikkerhetsnettet. Sett `OUTBOX_AUTO_SEND=false`
  for å slå av bakgrunnssendingen, for eksempel i tester.
- Samtidige avbestillinger låser bookingraden med `SELECT … FOR UPDATE`. Bare én
  lykkes, og den neste får `alreadyCancelled`.
- En endring avbestiller den gamle timen og frigjør `bookingSlot`-radene før den
  nye timen settes inn, slik at eleven kan velge en tid som overlapper den gamle.
- Databasetestene for bestilling, avbestilling, endring og e-postkøen krever en
  egen testdatabase:
  `TEST_DATABASE_URL=mysql://…/test_booking npm run test:db`. Navnet må begynne
  med `test`, så testene ikke kan peke på utviklingsdata. Uten variabelen hoppes
  testene over.
- Påloggingskoder sendes direkte fra `emailOTP`-callbacken med en delt pooled
  Nodemailer-transport, uten å vente på sendingen. De går aldri via
  `emailOutbox`, som bare håndterer booking-e-post og ikke skal ha koder.
- Ledige tider lagres aldri som rader. De beregnes fra regler og unntak, minus
  opptatte `bookingSlot`-rader.

## Konvensjoner

- Kode, kommentarer, commit-meldinger og API-feilkoder er engelske.
- Alt brukeren ser er norsk bokmål, med `nb-NO` og `Europe/Oslo` for dato og tid.
- `camelCase` for variabler, funksjoner, `lib/`-filer og databasekolonner,
  `PascalCase` for typer og komponenter.
- URL-er og rutemapper er norske på offentlige sider (`/radgiver`,
  `/time/[token]`) og engelske under `/api/`.
- Ingen `any`. Typer hentes fra Drizzle-skjemaet og Zod.
- All input valideres med Zod, også rute- og søkeparametre.
- Søk, sortering og filtre skjer i klienttilstand, uten å endre adressen.

## Skjermbilder

<!-- Legg inn bilder her når de er laget, for eksempel:
![Forsiden](docs/images/forside.png)
-->

Skjermbilder av forsiden, bestillingsskjemaet, `/time/[token]`, rådgiverområdet
og adminområdet kommer her.

## Lisens

Koden er skrevet som en skoleoppgave. Skolens logo og grafiske profil i
`public/brand/` og temaet tilhører Hamar katedralskole og Innlandet
fylkeskommune, og er bare brukt for å vise hvordan en slik tjeneste kunne sett
ut i dette oppdraget. De kan ikke gjenbrukes uten tillatelse fra rettighetshaver.

## Teknisk Dokumentasjon med mer grundig informajson om prosjektet skrevet av ki ikke egenskrevet dokumentasjon

- [egenskrevet hoved dokumentasjon](/dokumentasjon/reflekjson.md)

### ikke egenskrevet

- [Database](docs/database.md)
- [API](docs/api.md)
- [Drift](docs/operations.md)
- [Deployment](docs/deployment.md)
- [Design](docs/design.md)
- [Testing](docs/testing.md)
- [Tilgjengelighet](docs/accessibility.md)
- [oppsumert](docs/tekniske-opplysninger.md)
