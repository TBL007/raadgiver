# API

Alle offentlige ruter ligger under `/api`. De returnerer JSON og setter
`Cache-Control: no-store`. Feil har formen `{ "error": "kode" }`, og
valideringsfeil har i tillegg `issues: [{ field, message }]`. Feilkodene er
engelske fordi de brukes i koden; meldingene er norske fordi de vises til
brukeren.

Autentiserte ruter bruker Better Auth-sesjonen og sjekker rollen på serveren.
Det er ikke nok å skjule knapper i grensesnittet.

## Offentlige ruter

### `GET /api/advisors`

Returnerer aktive rådgivere med navn, tittel, beskrivelse, kontaktinfo, bilde og
kategoriene de tilbyr.

```json
{
  "advisors": [
    {
      "id": 1,
      "name": "Ola Nordmann",
      "title": "Rådgiver for studiespørsmål",
      "description": "Ansvar for studiespesialisering.\nKlasser: 2STA, 2STB og 3STA.",
      "phone": "61234567",
      "publicEmail": "advisor1@example.test",
      "photoUrl": null,
      "categories": [{ "id": 1, "name": "Studieveiledning" }]
    }
  ]
}
```

Inaktive rådgivere er alltid filtrert bort.

### `GET /api/advisors/:id/categories`

Returnerer de aktive kategoriene en aktiv rådgiver tilbyr.

| Status | `error` | Betydning |
| --- | --- | --- |
| 400 | `invalidAdvisorId` | `id` er ikke et positivt heltall |
| 404 | `advisorNotFound` | Rådgiveren finnes ikke eller er inaktiv |

### `GET /api/availability`

Beregner ledige tider for én rådgiver og én kategori.

| Parameter | Påkrevd | Beskrivelse |
| --- | --- | --- |
| `advisorId` | ja | Rådgiverens id |
| `categoryId` | ja | Kategori rådgiveren tilbyr |
| `from` | nei | Første dato, `YYYY-MM-DD`. Standard er i dag |
| `to` | nei | Siste dato, `YYYY-MM-DD`. Standard er `from` + 30 dager |
| `duration` | nei | 15, 30 eller 45 minutter. Standard er 30 |

```json
{
  "advisorId": 1,
  "categoryId": 1,
  "from": "2026-12-01",
  "to": "2026-12-22",
  "durationMinutes": 30,
  "days": [
    {
      "date": "2026-12-07",
      "slots": [
        {
          "startAt": "2026-12-07T08:30:00.000Z",
          "endAt": "2026-12-07T09:00:00.000Z",
          "locationId": 1,
          "locationName": "Hamar – Storgata 10",
          "locationAddress": "Storgata 10, 2317 Hamar"
        }
      ]
    }
  ]
}
```

Tidene er i UTC. Klienten viser dem i `Europe/Oslo`. Rådgiveren må være aktiv og
tilby kategorien, ellers blir listen tom. Hver dag har en `date` i Oslo-tid, og
`startAt` er alltid et tidspunkt som hører til den datoen, også rundt
sommer- og vintertid. Dager uten ledige tider returneres med tom `slots`-liste,
slik at klienten kan vise dem som deaktiverte i datovelgeren.

Starttidene er tilpasset lengden: `vinduStart + n × duration`. Et vindu
09:00–12:00 gir 09:00, 09:30, 10:00 … for 30 minutter og 09:00, 09:45, 10:30,
11:15 for 45 minutter. Vinduer som er kortere enn timen, gir ingen tider.

`POST /api/bookings` er strengere på én måte og mer fleksibel på en annen: en
forespørsel godtas så lenge starttiden ligger på 15-minuttersrutenettet, hele
timen får plass i et vindu og ingen `bookingSlot` er opptatt. Tilpasningen over
styrer bare hvilke tider grensesnittet tilbyr.

| Status | `error` | Betydning |
| --- | --- | --- |
| 400 | `invalidRequest` | Ugyldig eller manglende parameter |

### `POST /api/bookings`

Oppretter en bestilling og returnerer den personlige lenken én gang.

```json
{
  "advisorId": 1,
  "categoryId": 1,
  "startAt": "2026-12-07T08:30:00.000Z",
  "durationMinutes": 30,
  "studentName": "Kari Elev",
  "studentEmail": "kari@example.test",
  "reason": "Jeg vil vite mer om studier i utlandet.",
  "replaces": "…"
}
```

`reason` er valgfri og kan ha maks 500 tegn. Alle felt valideres med Zod, og
kategorien må tilhørende rådgiveren.

`replaces` er valgfri. Den inneholder den personlige lenken til timen eleven
endrer. Den gamle timen låses, frigjøres og merkes som avbestilt i samme
transaksjon som den nye timen opprettes. Den nye timen får `replacesBookingId`
pekende på den gamle, og den gamle får `cancelReason` «Endret til ny tid» og
`sequence` økt med én. Feiler den nye tiden, rulles alt tilbake, også den gamle
timen. Ved endring sendes én `changed`-e-post til elev og rådgiver, ikke en
separat avbestillings-e-post.

Svar `201`:

```json
{
  "bookingId": "0b7c2d6e-6f4c-4c1e-9d0f-8c5f5a1f2b3c",
  "manageToken": "…",
  "manageUrl": "http://localhost:3000/time/…?ny=1",
  "startAt": "2026-12-07T08:30:00.000Z",
  "endAt": "2026-12-07T09:00:00.000Z",
  "locationName": "Hamar – Storgata 10",
  "locationAddress": "Storgata 10, 2317 Hamar"
}
```

| Status | `error` | Betydning |
| --- | --- | --- |
| 400 | `invalidJson` | Kroppen er ikke gyldig JSON |
| 400 | `invalidRequest` | Valideringen feilet, se `issues` |
| 400 | `invalidStartAt` | `startAt` er ikke en gyldig dato |
| 400 | `invalidRequest` | Kategorien tilbys ikke av rådgiveren |
| 404 | `advisorUnavailable` | Rådgiveren er inaktiv eller finnes ikke |
| 409 | `slotTaken` | Tiden ble tatt av noen andre |
| 409 | `replacesInvalid` | Lenken i `replaces` kan ikke endres lenger |
| 500 | `internalError` | Uventet feil |

Ved `409` skal klienten hente ledige tider på nytt og be eleven velge en annen
tid. Bestillingen og alle `bookingSlot`-radene skrives i én transaksjon.
E-post sendes ikke i denne forespørselen.

### `GET /api/bookings/:token/prefill`

Returnerer opplysningene som skal fylle ut skjemaet når eleven endrer timen.

```json
{
  "advisorId": 1,
  "categoryId": 1,
  "durationMinutes": 30,
  "studentName": "Kari Elev",
  "studentEmail": "kari@example.test",
  "reason": "Jeg vil vite mer om studier i utlandet."
}
```

Ruten svarer `404 notFound` for ukjent eller utløpt lenke, og `409 notAvailable`
når timen ikke lenger kan endres (for sent, avbestilt, endret eller
gjennomført). Klienten skal da falle tilbake til et vanlig bestillingsskjema.

### `POST /api/bookings/:token/cancel`

Avbestiller timen. Kroppen er valgfri:

```json
{ "reason": "Jeg ble syk." }
```

`reason` kan ha maks 500 tegn. Avbestillingen krever at timen fortsatt kan
endres, altså at den er `upcoming` og utenfor `CANCEL_DEADLINE_HOURS`. Alt skjer
i én transaksjon med radlås: status settes til `cancelledByStudent`,
`cancelledAt` og `cancelReason` skrives, `sequence` økes, `bookingSlot`-radene
slettes, ventende påminnelser merkes `skipped`, og én `cancelled`-e-post per
mottaker legges i outboxen. Radlåsen gjør samtidige avbestillinger trygge: bare
én lykkes.

| Status | `error` | Betydning |
| --- | --- | --- |
| 400 | `invalidJson` | Kroppen er ikke gyldig JSON |
| 400 | `invalidRequest` | `reason` er for lang |
| 404 | `notFound` | Ukjent eller utløpt lenke |
| 409 | `tooLate` | Fristen er passert eller timen er gjennomført |
| 409 | `alreadyCancelled` | Timen er allerede avbestilt eller endret |
| 500 | `internalError` | Uventet feil |

Svar `200`:

```json
{ "status": "cancelled", "bookingId": "0b7c2d6e-6f4c-4c1e-9d0f-8c5f5a1f2b3c" }
```

### `GET /api/bookings/:token/calendar.ics`

Returnerer timen som en kalenderfil. Svaret er ikke JSON:

```
Content-Type: text/calendar; charset=utf-8
Content-Disposition: attachment; filename="veiledning.ics"
Cache-Control: no-store
```

Filen inneholder `UID` på formen `booking-{id}@{vert}`, `SEQUENCE` fra
`booking.sequence`, start og slutt i UTC, `SUMMARY` «Veiledning hos {rådgiver}»,
`LOCATION`, en `DESCRIPTION` med kategori, grunn og lenken til `/time/[token]`, og
en påminnelse (`VALARM`) én time før. Avbestilte og endrede timer gir
`METHOD:CANCEL` og `STATUS:CANCELLED`, slik at en kalender som allerede har
hendelsen, fjerner den i stedet for å legge til en ny.

| Status | `error` | Betydning |
| --- | --- | --- |
| 404 | `notFound` | Ukjent eller utløpt lenke |

### `GET /api/resources`

Returnerer aktive ressurser, valgfritt filtrert.

| Parameter | Beskrivelse |
| --- | --- |
| `q` | Fritekst i tittel, beskrivelse, utgiver og tema |
| `topic` | Temaets `slug`, for eksempel `okonomi` |

```json
{
  "topics": [{ "id": 3, "slug": "okonomi", "name": "Økonomi og stipend", "description": "…" }],
  "resources": [
    {
      "id": 7,
      "title": "Stipend og lån",
      "description": "…",
      "url": "https://lanekassen.no/nb-NO/stipend-og-lan/",
      "provider": "Lånekassen",
      "type": "service",
      "topicSlug": "okonomi",
      "topicName": "Økonomi og stipend",
      "sortOrder": 10
    }
  ],
  "count": 1
}
```

Søket normaliserer æ, ø og å, slik at `okonomi` og `økonomi` gir samme treff.

Siden `/ressurser` laster alle aktive ressurser og temaer én gang og filtrerer i
klienten, bruker ikke sideadressen `q` eller `tema` lenger. API-ruten beholdes for
andre klienter og for fremtidige større lister.

### `GET /api/health`

Enkel helsesjekk for drift. Returnerer `{ "status": "ok" }` når databasen svarer,
ellers 503 med `{ "status": "error" }`. Svaret inneholder ingen detaljer om feilen;
den logges på serveren.

## Planlagte jobber

Alle cron-rutene er `POST`, krever `x-cron-secret` med verdien fra `CRON_SECRET`,
og avvises med 404 når hemmeligheten mangler eller er feil, når `CRON_SECRET` ikke
er satt, eller når `x-forwarded-for` inneholder en adresse som ikke er loopback.
Sistnevnte betyr at kallet må komme fra serveren selv og ikke gjennom nginx.
Svarene er JSON med antall, uten tekst om enkelttimer eller mottakere. Se
`docs/operations.md` for crontab.

### `POST /api/cron/send-outbox`

Sender e-poster som er due. Kjøres hvert minutt.

```json
{
  "claimed": 2,
  "sent": 2,
  "skipped": 0,
  "failed": 0,
  "retried": 0,
  "aborted": false
}
```

`aborted` er `true` når SMTP-innlogging eller Gmails dagskvote feiler. Da settes
de gjenstående radene tilbake til `pending` uten at forsøkene telles.

### `POST /api/cron/queue-reminders`

Sikkerhetsnett for påminnelser som aldri ble lagt i køen. Kjøres hvert 5. minutt
og returnerer `{ "queued": 0, "checked": 3 }`. Den lager aldri en påminnelse for
en time som allerede har en rad.

### `POST /api/cron/cleanup`

Opprydding etter `RETENTION_MONTHS` (standard 12). Returnerer
`{ "bookings": 4, "emails": 9, "sessions": 2, "verifications": 1 }`. Sletter også
e-posthistorikk eldre enn 30 dager, utløpte sesjoner og utløpte påloggingskoder,
og skriver én rad i `auditLog` med `actorUserId = NULL`.

## Rådgiverruter

Alle `/api/advisor/*`-rutene krever en innlogget rådgiver. Rådgiverraden hentes
alltid fra sesjonen, aldri fra forespørselen. Manglende sesjon gir `401
{ "error": "unauthorized" }`, en annen rolle gir `403 { "error": "forbidden" }`.
En administrator får ikke rådgivertilgang automatisk. Alle svarene har
`Cache-Control: no-store` og `Referrer-Policy: no-referrer`.

Alle endringer skriver en rad i `auditLog` med `actorUserId` fra sesjonen.

| Metode | Rute | Tilgang | Formål |
| --- | --- | --- | --- |
| GET | `/api/advisor/bookings` | rådgiver | Egne timer i et tidsrom, delt i sider |
| POST | `/api/advisor/bookings/[id]/cancel` | rådgiver | Avbestill egen time |
| POST | `/api/advisor/bookings/[id]/remind` | rådgiver | Send ekstra påminnelse |
| POST | `/api/advisor/bookings/[id]/status` | rådgiver | Marker gjennomført eller ikke møtt |
| GET | `/api/advisor/bookings.ics` | rådgiver | Last ned egen kalender |
| GET | `/api/advisor/feed/[token]/calendar.ics` | offentlig med token | Abonnementskalender |
| POST | `/api/advisor/feed/regenerate` | rådgiver | Lag nytt abonnementstoken |
| GET, POST | `/api/advisor/availability-rules` | rådgiver | List og lag faste tider |
| PATCH, DELETE | `/api/advisor/availability-rules/[id]` | rådgiver | Endre eller slett fast tid |
| GET, POST | `/api/advisor/availability-exceptions` | rådgiver | List og lag unntak |
| PATCH, DELETE | `/api/advisor/availability-exceptions/[id]` | rådgiver | Endre eller slett unntak |
| GET | `/api/advisor/availability-preview` | rådgiver | Ledige vinduer neste dager |
| GET, PUT | `/api/advisor/categories` | rådgiver | Se og velge kategorier |

### `GET /api/advisor/bookings?from=&to=&offset=`

Rådgiverens egne timer i et tidsrom, sortert på starttid. `from` og `to` er
ISO-tidspunkter og er valgfrie; standard er 30 dager tilbake til 90 dager fram.
Maks 500 rader per tidsrom, 100 per svar, og `offset` henter neste del med «Last
inn flere». Svarer `{ "bookings": [], "hasMore": false }`.

### `POST /api/advisor/bookings/:id/cancel`

Avbestiller rådgiverens egen time, med valgfri `{ "reason": "..." }`. Slottene
slettes, ventende påminnelser hoppes over, `sequence` økes, og `cancelled`-e-post
legges i køen til elev og rådgiver i samme transaksjon. Gjentatt kall på en
allerede avbestilt time er idempotent og sender ingen ny e-post. Andre statuser
gir `409`.

### `POST /api/advisor/bookings/:id/remind`

Legger en `reminder` til eleven i køen med `sendAfter = now`. Bare kommende
`booked`-timer. Maks én påminnelse per time per time; ellers `429` med norsk
melding.

### `POST /api/advisor/bookings/:id/status`

Setter `{ "status": "completed" | "noShow" }`. Bare etter starttidspunktet og
bare fra `booked`.

### `GET /api/advisor/bookings.ics`

Kalenderfil med alle kommende `booked`-timer. `UID` er stabil per booking og
`SEQUENCE` følger tabellen.

### `GET /api/advisor/feed/:token/calendar.ics`

Offentlig abonnementskalender med samme timer, gitt at tokenet finnes. Svarer
`Cache-Control: private, max-age=300`. Alle som har lenken kan se timene.

### `POST /api/advisor/feed/regenerate`

Lager et nytt abonnementstoken og ugyldiggjør det gamle.

### `/api/advisor/availability-rules`

`GET` lister faste tider, `POST` lager en, `PATCH`/`DELETE` på `/:id` endrer eller
sletter. Body har `weekday` (1–7), `startMinute`, `endMinute`, `locationId`,
`validFrom`, `validTo` og `active`. Tider må ligge på 15-minuttersrutenettet, og
slutten må være etter starten. En helt lik regel avvises med `409`.

Om endringen gjør kommende bookinger ugyldige, svarer ruten først
`409 { "error": "affectedBookings", "bookings": [...] }`. Kall samme rute på
nytt med `affectedAction: "keep"` for å beholde timene, eller `"cancel"` for å
avbestille dem med e-post til elevene. Ingenting slettes automatisk.

### `/api/advisor/availability-exceptions`

Samme mønster som reglene. Body har `date`, `type` (`blocked`, `extra` eller
`locationOverride`), valgfri `startMinute`/`endMinute`, `locationId` og `note`.
`extra` krever tid og sted, `locationOverride` gjelder hele dagen og krever sted.

### `GET /api/advisor/availability-preview?from=&to=`

Ledige vinduer og antall bookede timer per dag for en kort periode (maks 31
dager, standard 14 dager framover). Bruker samme beregning som den offentlige
bestillingssiden.

### `GET /api/advisor/categories` og `PUT /api/advisor/categories`

`GET` lister alle aktive kategorier med `selected` for de rådgiveren tilbyr.
`PUT` erstatter utvalget med `{ "categoryIds": [1, 2] }`; minst én kategori
kreves, og alle id-ene må finnes og være aktive.

### `POST /api/categories`

Rådgiver kan opprette en felles kategori med `{ "name": "...", "description":
"..." }`. Navnet må være unikt. Endring og deaktivering av felles kategorier er
forbeholdt administrator i en senere fase.

### `/api/locations`

`GET` lister alle steder, `POST` lager et, og `PATCH /api/locations/:id` endrer
`name`, `address`, `onlineUrl` og `active`. Et sted som brukes av en aktiv regel
eller et unntak kan ikke deaktiveres (`409 { "error": "inUse" }`). Etter en
endring oppdateres fremtidige bookinger som får nytt sted, med økt `sequence` og
én `locationChanged`-e-post hver.

## Administratorruter

Alle `/api/admin/*`-rutene krever innlogget administrator. Manglende sesjon gir
`401`, andre roller `403`, og alle endringer skriver til `auditLog`.

| Metode | Rute | Formål |
| --- | --- | --- |
| GET | `/api/admin/bookings` | Alle timer, delt i sider |
| DELETE | `/api/admin/bookings/[id]` | Permanent sletting av avsluttet time |
| POST | `/api/admin/bookings/[id]/cancel` | Avbestill |
| POST | `/api/admin/bookings/[id]/status` | Marker gjennomført eller ikke møtt |
| GET, POST | `/api/admin/advisors` | List og opprett rådgivere |
| PATCH | `/api/admin/advisors/[id]` | Rediger profil og navn |
| PATCH | `/api/admin/advisors/[id]/email` | Endre innloggingsadresse |
| POST | `/api/admin/advisors/[id]/disable` | Deaktiver |
| POST | `/api/admin/advisors/[id]/enable` | Aktiver |
| POST | `/api/admin/advisors/[id]/move` | Flytt opp eller ned |
| GET, POST | `/api/admin/categories` | List og opprett kategorier |
| PATCH, DELETE | `/api/admin/categories/[id]` | Endre eller slett kategori |
| GET, POST | `/api/admin/resource-topics` | List og opprett ressurstemaer |
| PATCH, DELETE | `/api/admin/resource-topics/[id]` | Endre eller slett tema |
| GET, POST | `/api/admin/resources` | List og opprett ressurser |
| PATCH, DELETE | `/api/admin/resources/[id]` | Endre eller slett ressurs |
| GET, PUT | `/api/admin/site-content` | Les og lagre forsidetekster |

- `GET /api/admin/bookings?from=&to=&offset=` lister alles timer med
  rådgiver, samme deling og standardperiode som rådgiverlisten.
- `DELETE /api/admin/bookings/:id` sletter permanent, men bare avbestilte,
  gjennomførte, ikke-møtte eller allerede avsluttede timer. Slots og e-postkø
  følger med, og loggraden inneholder ikke elevens opplysninger.
- `POST /api/admin/bookings/:id/cancel` og `.../status` gjenbruker logikken fra
  rådgiverområdet, med e-post og samme transaksjonsregler.
- `GET/POST /api/admin/advisors`, `PATCH /api/admin/advisors/:id` for profil og
  navn, `PATCH .../:id/email` for innloggingsadressen (bekreftes eget steg),
  `POST .../:id/disable`, `.../enable` og `.../move` (`{ "direction": "up" |
  "down" }`). Deaktivering beholder alle data, blokkerer nye timer, og svarer
  `409` med antall fremtidige timer til administratoren velger
  `{ "affectedAction": "keep" | "cancel" }`. En administrator kan ikke
  deaktivere seg selv, og minst én administrator må alltid finnes.
- `GET/POST /api/admin/categories` og `PATCH/DELETE .../:id` med navn,
  beskrivelse, sortering og aktiv. En kategori som har vært brukt kan ikke
  slettes, bare deaktiveres.
- `GET/POST /api/admin/resource-topics`, `PATCH/DELETE .../:id`, og tilsvarende
  for `/api/admin/resources`. Et tema med ressurser kan ikke slettes. Endringer
  kaller `revalidatePath("/ressurser")`, så den offentlige siden viser dem med en
  gang.
- `GET/PUT /api/admin/site-content` lagrer de tre forsidetekstene. Tom verdi
  fjerner raden og bruker den innebygde standardteksten. `revalidatePath("/")`
  oppdaterer forsiden.
- `/api/locations` og `/api/locations/:id` er åpne for både rådgiver og
  administrator. Et sted som brukes av en aktiv regel eller et unntak kan ikke
  deaktiveres.

## Autentisering

### `/api/auth/[...all]`

Better Auth sine egne ruter. E-post og engangskode går gjennom `emailOTP`-pluginen.
Koden logges i terminalen når `NODE_ENV !== "production"`.

Koden sendes direkte med Nodemailer fra `sendVerificationOTP` og legges aldri i
`emailOutbox`, fordi køen lagrer innholdet i klartekst. Better Auth lagrer bare en
hash av koden i `verification`, og `sendVerificationOTP` venter ikke på
e-postsendingen, slik at svaret tar like lang tid for kjente og ukjente adresser.
Ukjente adresser får samme svar som kjente, fordi `disableSignUp` er slått på.

Forespørsler om ny kode er begrenset til tre per minutt per IP
(`rateLimit.customRules`) og tre per minutt per e-postadresse (i minnet i
prosessen).

## Ruter som ikke er bygget ennå

Følgende grupper er dokumentert i prosjektplanen, men hører til senere faser:

- `/api/admin/*` for administrator
