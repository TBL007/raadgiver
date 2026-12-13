# Rådgivertime

Timebestilling for utdannings- og yrkesrådgivere ved Hamar katedralskole.
Nettsiden er en prototype laget som skoleoppgave, ikke den offisielle nettsiden
til skolen.

Elever kan bestille en ledig tid uten å logge inn, og får en personlig lenke til
timen. Rådgivere og administratorer logger inn med e-post og engangskode.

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

| Variabel | Bruk |
| --- | --- |
| `APP_BASE_URL` | Offentlig base-URL, brukes i lenker |
| `BETTER_AUTH_URL` | Base-URL for Better Auth |
| `BETTER_AUTH_SECRET` | Hemmelighet for sesjoner og engangskoder |
| `DATABASE_URL` | `mysql://bruker:passord@vert:3306/database` |
| `GMAIL_USER` | Gmail-adressen som sender e-post |
| `GMAIL_APP_PASSWORD` | App Password for Gmail |
| `CRON_SECRET` | Delt hemmelighet for `/api/cron/*` |
| `CANCEL_DEADLINE_HOURS` | Timer før timen når endring stenger |

Hvis en lokal MariaDB-bruker bruker `caching_sha2_password` uten TLS, kan du legge
til `?allowPublicKeyRetrieval=true` i `DATABASE_URL` lokalt. Appen tillater dette
automatisk utenfor produksjon. Bruk TLS med gyldig sertifikat i produksjon.

### Testkontoer fra seed

Seed-skriptet lager tre kontoer. Det finnes ingen offentlig registrering. Logg inn
på `/logg-inn` med en engangskode. I utvikling skrives koden ut i terminalen, og
e-post sendes bare når Gmail-innstillingene er satt.

| E-post | Rolle |
| --- | --- |
| `admin@example.test` | admin |
| `advisor1@example.test` | rådgiver |
| `advisor2@example.test` | rådgiver |

Skriptet lager også kategorier, to steder, ukentlig tilgjengelighet, ett unntak,
sju ressurstemaer og fjorten ressurser. Det kan kjøres flere ganger: det
oppdaterer seed-dataene og bygger opp igjen regler og kategorikoblinger, uten å
røre eksisterende bestillinger. Skriptet nekter å kjøre når `NODE_ENV` er
`production`.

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
npm run db:generate  # lag en migrering fra skjemaet
npm run db:migrate   # kjør migreringer
npm run db:seed      # legg inn utviklingsdata
npm run admin:create # opprett eller oppgrader en administrator
```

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

Mister du lenken, lager du bare en ny bestilling. E-postsending og cron-ruten
kommer i en senere fase, så bekreftelsen ligger foreløpig i `emailOutbox` og ikke
i innboksen.

## Struktur

```
src/
  app/            sider og API-ruter
  components/     delte UI-komponenter
  db/             Drizzle-skjema og migreringer
  lib/            forretningslogikk: auth, db, tid, token, tilgjengelighet,
                  booking, ressurser
  styles/         tema basert på Designsystemet
docs/             database-, API- og designs dokumentasjon
scripts/          seed og server-skript
```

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
  stedsendring, med ferdig rendret HTML og ren tekst i `emailOutbox`.
- `/logg-inn` med e-post og engangskode, `/radgiver` og `/admin` med skall og
  plassholdersider, og en lesbar liste over alle timer på `/admin/timer`.
- Personvern og tilgjengelighet med innhold tilpasset prototypen.

## Tekniske notater

- `src/proxy.ts` er Next.js 16-navnet på filen som før het middleware. Den gjør
  bare en optimistisk cookisjekk; ekte autorisasjon skjer i `requireRole` på
  serveren.
- Alle tidsstempler lagres i UTC. Visning bruker `Europe/Oslo` og `nb-NO`.
- `bookingSlot` har sammensatt primærnøkkel på `(advisorId, slotStart)`.
  Duplikatnøkkel er databasens garanti mot dobbeltbooking.
- Bestillingslenker bruker et tilfeldig token på 32 byte. Bare SHA-256-hashen
  lagres i `booking.manageTokenHash`.
- Bestillings-e-post sendes ikke i samme forespørsel som bestillingen. Den legges
  i `emailOutbox` med ferdig rendret innhold og leveres av en cron-jobb i en
  senere fase. Fordi den personlige lenken inneholder et token som bare finnes når
  raden lages, ligger den i e-postteksten til meldingen er sendt. Sendingen skal
  tømme `bodyHtml` og `bodyText` med en gang.
- Samtidige avbestillinger låser bookingraden med `SELECT … FOR UPDATE`. Bare én
  lykkes, og den neste får `alreadyCancelled`.
- En endring avbestiller den gamle timen og frigjør `bookingSlot`-radene før den
  nye timen settes inn, slik at eleven kan velge en tid som overlapper den gamle.
- Databasetestene for avbestilling og endring krever en egen testdatabase:
  `TEST_DATABASE_URL=mysql://…/test_booking npm run test:db`. Navnet må begynne
  med `test`, så testene ikke kan peke på utviklingsdata. Uten variabelen hoppes
  testene over.
- Påloggingskoder sendes direkte fra `emailOTP`-callbacken med en delt pooled
  Nodemailer-transport, uten å vente på sendingen. De går aldri via
  `emailOutbox`, som lagrer innhold i klartekst.
- Ledige tider lagres aldri som rader. De beregnes fra regler og unntak, minus
  opptatte `bookingSlot`-rader.

## Dokumentasjon

- [Database](docs/database.md)
- [API](docs/api.md)
- [Design](docs/design.md)
