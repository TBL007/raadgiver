# Database

MariaDB 10.6+ (MySQL 8+ works too) with Drizzle ORM. All timestamps are stored
in UTC. Norwegian display values are produced in the UI layer, never stored.

The schema lives in `src/db/schema.ts`, migrations in `src/db/migrations/`.
Generate a migration with `npm run db:generate`, apply it with
`npm run db:migrate`, and update this document in the same commit whenever the
schema changes.

## ER diagram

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

## Table notes

### Authentication

`user`, `session`, `account` and `verification` match the Better Auth Drizzle
schema. The only addition is `user.role` (`advisor` or `admin`). There is no
public sign-up; accounts are created by the seed script or an admin.

Real admins are created with `npm run admin:create`. The script inserts a user
with `role = 'admin'` and `emailVerified = true`, or promotes the existing user
with the same email. It writes no `account` row and no password: login is the
email one-time code. Seed data is for development only and the script refuses to
run when `NODE_ENV` is `production`.

### Advisors and categories

`advisor` is a profile for a `user` with the advisor role. Advisors are never
deleted: `active = false` plus `disabledAt` hides them from public lists and
blocks new bookings while keeping their history.

`publicEmail` and `photoUrl` are the values shown on public advisor cards.
`title` carries the advisor's subject area or programme description.

`displayName` is the public name on the card and falls back to the user's name
when empty. `sortOrder` decides the order in public lists; the admin area swaps
two neighbours when an advisor is moved up or down.

`feedToken` is the bearer token in the advisor's public calendar subscription
link. It is stored in plain text because the advisor must be able to copy the
link later. A new token invalidates the old link immediately; the old value
simply stops matching.

`description` is free text shown on the advisor card, with line breaks
preserved. Which programmes and classes the advisor covers is stored there as
plain text, not in separate columns and not as markdown.

`category` and `advisorCategory` form a many-to-many relationship. Categories
are used to group advisors on the front page and in the booking form. A booking
also stores `categoryId` plus a snapshot of the category name, so the chosen
topic stays readable if a category is renamed later.

### Availability

`availabilityRule` is the recurring weekly schedule. `weekday` follows ISO
numbering (1 = Monday, 7 = Sunday) and the start/end values are minutes from
midnight in `Europe/Oslo`, so the rules stay correct across DST changes.
`validFrom`/`validTo` limit a rule to a date range. Inactive rules stay in the
advisor's list but are ignored when availability is computed.

`availabilityException` overrides a single Oslo calendar date:

- `type = blocked` with no times closes the whole day.
- `type = blocked` with times closes that range.
- `type = extra` adds an extra window with its own location.
- `type = locationOverride` moves every window that day to the given location.

`isAvailable` mirrors the type for the availability calculation: false only for
`blocked`.

Free time is never stored. It is computed from the rules and exceptions, minus
the rows in `bookingSlot`.

### Bookings and double booking

`status` is `booked`, `cancelledByStudent`, `cancelledByAdvisor`, `completed`
or `noShow`.

A booking stores a snapshot of the location name and address, so old
confirmations stay readable if the location is renamed. It also stores the
chosen category id and category name snapshot. `reason` is the student's
optional note, capped at 500 characters by validation.

`bookingSlot` contains one row per occupied 15-minute block. Its composite
primary key `(advisorId, slotStart)` is the database-level guarantee against
double booking. The booking and all of its slots are written in one
transaction; a duplicate-key error means the time was taken.

`manageTokenHash` stores the SHA-256 hash of the personal management token and
is the only value used for lookups. The plain token is returned once, when the
booking is created.

`manageTokenEnc` stores the same token encrypted with AES-256-GCM under
`TOKEN_ENCRYPTION_KEY`, as `iv.tag.cipher` in base64url. Reminders and
location-change emails are rendered when they are sent, long after the request
that created the booking, so they need to be able to rebuild the link. The hash
stays the lookup key; the encrypted value is never compared or indexed. Old rows
without `manageTokenEnc`, and rows that fail to decrypt, produce an email
without the link and the text «Bruk lenken i bekreftelsen din.».

`sequence` starts at 0 and is used as `SEQUENCE` in calendar files. It increases
on every change that affects the calendar entry: cancellation, a change to a new
time, and a location change.

`replacesBookingId` points from a new booking to the booking it replaced. It is
`NULL` for a normal booking. The link keeps the history readable and is what
makes the old booking show as «endret til en ny tid» instead of just cancelled.

`cancelReason` is the optional reason the student gave when cancelling, or the
fixed text «Endret til ny tid» when the booking was replaced. It is capped at
500 characters by validation.

### Email outbox

Email is never sent inside the request that creates a booking. `emailOutbox`
is filled in the same transaction and delivered later by
`/api/cron/send-outbox`. The unique key
`(bookingId, type, toEmail, sendAfter)` prevents duplicate messages. Student and
advisor each get their own row with their own address in `toEmail`, so the same
type can go to both recipients.

No email text is stored. Subject, HTML, plain text and the `.ics` attachment are
built at send time from the booking row by `renderEmail` in
`src/lib/emailTemplates.ts`. This keeps personal text out of the queue and lets
the personal link be rebuilt from `booking.manageTokenEnc`.

`bookingId` is required because the outbox only handles booking emails:
`confirmation`, `reminder`, `locationChanged`, `cancelled` and `changed`.
Login codes are not queued. They are sent directly by the Better Auth
`emailOTP` callback, and the queue would otherwise store the code.
Better Auth stores only a hash of the code in `verification`.

`status` is `pending`, `sending`, `sent`, `failed` or `skipped`:

- `pending` is ready to send once `sendAfter` has passed.
- `sending` means a worker claimed the row and set `claimedAt`. A claim older
  than ten minutes is treated as abandoned and can be reclaimed.
- `sent` has `sentAt`.
- `failed` means five attempts failed.
- `skipped` is used when an unsent email is no longer relevant, for example a
  reminder for a booking the student cancels or changes.

`lastError` stores an error code, never the SMTP message, because Gmail error
text can contain the recipient address. `attempts` counts real send attempts;
an SMTP login or daily-limit failure puts the rows back to `pending` without
consuming an attempt.

The `.ics` attachment is not stored either. It is built from the booking row and
its `sequence` when the email is sent, using the same function as
`/api/bookings/:token/calendar.ics`.

### Resources

`resourceTopic` groups curated links on `/ressurser`. `resource` stores a link
to an official source with a short Norwegian description, the publisher name
(`provider`) and a type used for the icon and label.

### Audit and content

`auditLog` records administrative and system actions. `actorUserId` is nullable
so scheduled jobs can write an entry with no signed-in user. `siteContent` is a
key/value store for editable text that does not warrant its own table.
