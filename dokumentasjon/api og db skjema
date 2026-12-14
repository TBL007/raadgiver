# Database

MariaDB, database `booking`. Schema defineres i `src/db/schema.ts` (Drizzle), migreringer ligger i `src/db/migrations`.
![](/dokumentasjon/media/database-schema.png)

```mermaid
erDiagram
    user ||--o| advisor : "has profile"
    user ||--o{ session : "owns"
    user ||--o{ account : "owns"
    user ||--o{ auditLog : "acts in"
    user ||--o{ siteContent : "last edited"

    advisor ||--o{ advisorCategory : "offers"
    category ||--o{ advisorCategory : "is offered by"

    advisor ||--o{ availabilityRule : "has weekly"
    location ||--o{ availabilityRule : "takes place at"
    advisor ||--o{ availabilityException : "has overrides"
    location ||--o{ availabilityException : "optionally at"

    advisor ||--o{ booking : "receives"
    category ||--o{ booking : "chosen for"
    location ||--o{ booking : "snapshot of"
    booking ||--o{ bookingSlot : "occupies"
    advisor ||--o{ bookingSlot : "blocks"
    booking ||--o{ emailOutbox : "queues"

    resourceTopic ||--o{ resource : "groups"

    user {
        varchar id PK
        varchar name
        varchar email UK
        boolean emailVerified
        text image
        enum role "advisor | admin"
        datetime createdAt
        datetime updatedAt
    }

    session {
        varchar id PK
        varchar userId FK
        varchar token UK
        datetime expiresAt
        varchar ipAddress
        text userAgent
        datetime createdAt
        datetime updatedAt
    }

    account {
        varchar id PK
        varchar userId FK
        varchar providerId
        varchar accountId
        text accessToken
        text refreshToken
        text idToken
        datetime accessTokenExpiresAt
        datetime refreshTokenExpiresAt
        text scope
        text password
        datetime createdAt
        datetime updatedAt
    }

    verification {
        varchar id PK
        varchar identifier
        text value
        datetime expiresAt
        datetime createdAt
        datetime updatedAt
    }

    advisor {
        int id PK
        varchar userId FK "unique, cascade"
        varchar title
        varchar displayName "public name, falls back to user.name"
        int sortOrder "order in public lists"
        text description "programmes and classes, plain text"
        varchar phone
        varchar publicEmail
        varchar photoUrl
        varchar feedToken UK "calendar subscription bearer token"
        boolean active
        datetime disabledAt
        datetime createdAt
        datetime updatedAt
    }

    category {
        int id PK
        varchar name UK
        text description
        int sortOrder
        boolean active
        datetime createdAt
        datetime updatedAt
    }

    advisorCategory {
        int advisorId PK, FK
        int categoryId PK, FK
    }

    location {
        int id PK
        varchar name UK
        varchar address
        varchar onlineUrl "optional video meeting link"
        boolean active
        datetime createdAt
        datetime updatedAt
    }

    availabilityRule {
        int id PK
        int advisorId FK
        tinyint weekday "ISO 1-7"
        smallint startMinute "minutes from Oslo midnight"
        smallint endMinute
        int locationId FK
        date validFrom
        date validTo
        boolean active
        datetime createdAt
        datetime updatedAt
    }

    availabilityException {
        int id PK
        int advisorId FK
        date date
        enum type "blocked | extra | locationOverride"
        smallint startMinute
        smallint endMinute
        int locationId FK
        boolean isAvailable
        varchar note
        datetime createdAt
        datetime updatedAt
    }

    booking {
        varchar id PK
        int advisorId FK
        varchar studentName
        varchar studentEmail
        varchar studentPhone
        datetime startAt
        datetime endAt
        smallint durationMinutes
        int categoryId FK "nullable, restrict"
        varchar categoryName "snapshot"
        text reason "student's optional note"
        enum status "booked | cancelledByStudent | cancelledByAdvisor | completed | noShow"
        int locationId FK
        varchar locationName "snapshot"
        varchar locationAddress "snapshot"
        char manageTokenHash UK "SHA-256, used for lookups"
        text manageTokenEnc "AES-256-GCM, used for email links"
        varchar replacesBookingId FK "set null"
        int sequence "calendar sequence"
        datetime reminderSentAt
        datetime cancelledAt
        text cancelReason
        datetime createdAt
        datetime updatedAt
    }

    bookingSlot {
        int advisorId PK, FK
        datetime slotStart PK
        varchar bookingId FK "cascade"
    }

    emailOutbox {
        int id PK
        varchar bookingId FK "cascade"
        enum type "confirmation | reminder | locationChanged | cancelled | changed"
        varchar toEmail "student or advisor"
        enum status "pending | sending | sent | failed | skipped"
        int attempts
        datetime sendAfter
        datetime claimedAt "set by the sending worker"
        datetime sentAt
        text lastError "error code only"
        datetime createdAt
    }

    auditLog {
        bigint id PK
        varchar actorUserId FK "set null"
        varchar action
        varchar entityType
        varchar entityId
        json metadata
        datetime createdAt
    }

    siteContent {
        int id PK
        varchar contentKey UK
        text value
        varchar updatedByUserId FK "set null"
        datetime updatedAt
    }

    resourceTopic {
        int id PK
        varchar slug UK
        varchar name
        text description
        int sortOrder
        boolean active
        datetime createdAt
        datetime updatedAt
    }

    resource {
        int id PK
        int topicId FK "restrict"
        varchar title
        varchar description
        varchar url
        varchar provider
        enum type "guide | service | video | tool"
        int sortOrder
        boolean active
        datetime createdAt
        datetime updatedAt
    }
```

## Tabeller

| Tabell                               | Innhold                                                                                               |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `user`                               | Innloggingsbruker (Better Auth). Rolle `advisor` eller `admin`. Ingen offentlig registrering          |
| `session`, `account`, `verification` | Better Auth: økter, kontoer, engangskoder                                                             |
| `advisor`                            | Rådgiverprofil: navn, tittel, beskrivelse, telefon, bilde, kalender-token. Deaktiveres, slettes aldri |
| `category`                           | Samtaletema (f.eks. studievalg)                                                                       |
| `advisorCategory`                    | Kobling mellom rådgiver og kategori (mange-til-mange)                                                 |
| `location`                           | Møtested med adresse, evt. lenke til videomøte                                                        |
| `availabilityRule`                   | Fast ukentlig tilgjengelighet (ukedag 1-7, start/slutt i minutter fra midnatt)                        |
| `availabilityException`              | Unntak for én dato: `blocked`, `extra` eller `locationOverride`                                       |
| `booking`                            | Timebestilling med elevens navn, e-post, tidspunkt, status og kopi av sted og kategori                |
| `bookingSlot`                        | Én rad per opptatt 15-minuttersslot. Primærnøkkel (`advisorId`, `slotStart`) hindrer dobbeltbooking   |
| `emailOutbox`                        | Kø for e-post: bekreftelse, påminnelse, endring, avlysning                                            |
| `auditLog`                           | Hvem gjorde hva (handling, entitet, metadata som JSON)                                                |
| `siteContent`                        | Redigerbare tekster på nettsiden (nøkkel og verdi)                                                    |
| `resourceTopic`, `resource`          | Ressurssiden: temaer og eksterne lenker (vilbli, udir, lanekassen)                                    |

## Viktige designvalg

- **Dobbeltbooking:** løses i databasen via primærnøkkelen i `bookingSlot`, ikke bare i koden.
- **Eleven har ingen konto.** Eleven administrerer timen via en privat lenke med token. Kun hashen (`manageTokenHash`) brukes til oppslag, og tokenet er også lagret kryptert (AES-256-GCM med `TOKEN_ENCRYPTION_KEY`) slik at påminnelser kan inneholde lenken.
- **Historikk bevares:** `booking` lagrer kopi av sted og kategorinavn, og rådgivere deaktiveres i stedet for å slettes.
- **Statuser på booking:** `booked`, `cancelledByStudent`, `cancelledByAdvisor`, `completed`, `noShow`.
- **Statuser i e-postkøen:** `pending`, `sending`, `sent`, `failed`, `skipped`. Innloggingskoder sendes direkte og lagres aldri i køen.
- Alle tider vises i Europe/Oslo.

# API

Alle endepunkter ligger under `/api`. Tilgang:

- **Åpen:** ingen innlogging
- **Token:** elevens private lenke
- **Rådgiver / Admin / Ansatt:** innlogget bruker (Ansatt = rådgiver eller admin)
- **Cron:** kun fra serveren selv, med `x-cron-secret`

## Åpne (elever)

| Metode | Sti                                                   | Hva                                                        |
| ------ | ----------------------------------------------------- | ---------------------------------------------------------- |
| GET    | `/health`                                             | Helsesjekk (`{"status":"ok"}`, 503 ved feil)               |
| GET    | `/advisors`                                           | Liste over aktive rådgivere                                |
| GET    | `/advisors/{id}/categories`                           | Kategorier for en rådgiver                                 |
| GET    | `/categories`                                         | Kategorier                                                 |
| GET    | `/availability?advisorId&categoryId&from&to&duration` | Ledige tider. `duration` er 15, 30 eller 45                |
| GET    | `/resources`                                          | Ressurser gruppert etter tema                              |
| POST   | `/bookings`                                           | Opprett booking (navn, e-post, tidspunkt, varighet, årsak) |

## Token (elevens lenke)

| Metode | Sti                              | Hva                        |
| ------ | -------------------------------- | -------------------------- |
| GET    | `/bookings/{token}/prefill`      | Hent bookingen for endring |
| POST   | `/bookings/{token}/cancel`       | Avlys booking              |
| GET    | `/bookings/{token}/calendar.ics` | Kalenderfil for timen      |

## Rådgiver

| Metode        | Sti                                     | Hva                                              |
| ------------- | --------------------------------------- | ------------------------------------------------ |
| GET           | `/advisor/bookings`                     | Egne bookinger                                   |
| POST          | `/advisor/bookings/{id}/cancel`         | Avlys booking                                    |
| POST          | `/advisor/bookings/{id}/status`         | Sett status (fullført, uteblitt)                 |
| POST          | `/advisor/bookings/{id}/remind`         | Send påminnelse manuelt                          |
| GET, POST     | `/advisor/availability-rules`           | Ukentlige tider                                  |
| PATCH, DELETE | `/advisor/availability-rules/{id}`      | Endre eller slett regel                          |
| GET, POST     | `/advisor/availability-exceptions`      | Unntak (stengt, ekstra, annet sted)              |
| PATCH, DELETE | `/advisor/availability-exceptions/{id}` | Endre eller slett unntak                         |
| GET           | `/advisor/availability-preview`         | Forhåndsvis ledige tider                         |
| GET, PUT      | `/advisor/categories`                   | Egne kategorier                                  |
| GET           | `/advisor/bookings.ics`                 | Kalenderfil med egne bookinger                   |
| GET           | `/advisor/feed/{token}/calendar.ics`    | Kalenderabonnement (token i lenken)              |
| POST          | `/advisor/feed/regenerate`              | Lag ny abonnementslenke (gammel slutter å virke) |

## Admin

| Metode        | Sti                                       | Hva                       |
| ------------- | ----------------------------------------- | ------------------------- |
| GET, POST     | `/admin/advisors`                         | Liste og opprett rådgiver |
| PATCH         | `/admin/advisors/{id}`                    | Endre profil              |
| PATCH         | `/admin/advisors/{id}/email`              | Endre e-post              |
| POST          | `/admin/advisors/{id}/enable`, `/disable` | Aktiver eller deaktiver   |
| POST          | `/admin/advisors/{id}/move`               | Endre rekkefølge          |
| GET           | `/admin/bookings`                         | Alle bookinger            |
| POST          | `/admin/bookings/{id}/cancel`, `/status`  | Avlys eller sett status   |
| DELETE        | `/admin/bookings/{id}`                    | Slett booking             |
| GET, POST     | `/admin/categories`                       | Kategorier                |
| PATCH, DELETE | `/admin/categories/{id}`                  | Endre eller slett         |
| GET, POST     | `/admin/resource-topics`                  | Ressurstemaer             |
| PATCH, DELETE | `/admin/resource-topics/{id}`             | Endre eller slett         |
| GET, POST     | `/admin/resources`                        | Ressurser                 |
| PATCH, DELETE | `/admin/resources/{id}`                   | Endre eller slett         |
| GET, PUT      | `/admin/site-content`                     | Rediger tekster på siden  |

## Ansatt (rådgiver eller admin)

| Metode    | Sti               | Hva            |
| --------- | ----------------- | -------------- |
| GET, POST | `/locations`      | Møtesteder     |
| PATCH     | `/locations/{id}` | Endre møtested |

## Innlogging

| Sti       | Hva                                                                                    |
| --------- | -------------------------------------------------------------------------------------- |
| `/auth/*` | Better Auth. Innlogging med engangskode (6 siffer) på e-post, maks 3 forsøk per minutt |

## Cron (kun serveren)

| Metode | Sti                     | Hva                     |
| ------ | ----------------------- | ----------------------- |
| POST   | `/cron/send-outbox`     | Send ventende e-post    |
| POST   | `/cron/queue-reminders` | Legg påminnelser i køen |
| POST   | `/cron/cleanup`         | Rydd utdaterte data     |

Disse svarer `404` med mindre kallet kommer fra serveren selv (loopback) og har riktig `x-cron-secret`. Det betyr at de ikke kan nås utenfra via nginx.
