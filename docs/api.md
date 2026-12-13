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

- `/api/advisor/*` for rådgiverens egne timer og tilgjengelighet
- `/api/admin/*` for administrator
