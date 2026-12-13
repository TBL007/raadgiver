# Testing

Alt kjøres lokalt uten eksterne tjenester, bortsett fra databasetestene og
e2e-testene som trenger henholdsvis en testdatabase og en kjørende app.

## Kommandoer

```bash
npm test             # enhetstester (node:test via tsx)
npm run test:db      # databasetester, krever TEST_DATABASE_URL
npm run test:e2e     # Playwright + axe, krever seedet database
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint
npm run docs:check-schema  # schema mot docs/database.md
```

## Enhetstester

19 testfiler i `src/**/*.test.ts`, kjørt med `node:test` og `tsx`:

- **Tilgjengelighet** (`availability.test.ts`): ukentlige regler, unntak,
  gyldighetsperioder, DST-uken, slottgenerering og påvirkningsberegning.
- **Tid** (`time.test.ts`): Oslo-tid, sommertid og ISO-ukedag.
- **Bestilling** (`bookingValidation.test.ts`, `bookingState.test.ts`):
  inndata, frister og tilstander.
- **Rådgiver** (`advisorBookings.test.ts`, `advisorAvailabilityValidation.test.ts`,
  `advisorCategoryValidation.test.ts`): klientfiltrering, sortering, validering
  av regler, unntak og kategorier.
- **Steder** (`locationValidation.test.ts`): navn, adresse og videolenke.
- **Admin** (`adminBookings.test.ts`): rådgiverfilter, CSV-escaping,
  slettevilkår og statusvilkår.
- **E-post** (`emailTemplates.test.ts`, `ics.test.ts`, `reminderRules.test.ts`,
  `outbox`-relaterte tester): maler, kalenderfiler og påminnelsesregler.
- **Sikkerhet** (`token.test.ts`, `tokenCrypto.test.ts`, `cronAuth.test.ts`,
  `otpRateLimit.test.ts`): hashing, kryptering, cron-hemmelighet og
  begrensning av engangskoder.
- **Ressurser** (`resources.test.ts`): søk og filtrering.
- **Komponenter** (`BookingActions.test.ts`): handlinger i timen.

Siste kjøring: **165 tester, 165 bestått, 0 feilet** (19 filer).

## Databasetester

`npm run test:db` kjører `*.integration.ts` mot en kastbar MariaDB-database:

```bash
TEST_DATABASE_URL='mysql://user:pass@127.0.0.1:3306/test_raadgiver' npm run test:db
```

Databasenavnet må starte med `test`, så en feilkonfigurert URL ikke kan treffe
utviklings- eller produksjonsdata. Testene migrerer skjemaet selv.

- `bookingService.integration.ts`: bestilling, endring, avbestilling og
  dobbeltbooking.
- `outbox.integration.ts`: kø, sending, retry, skip og opprydding.
- `locationSync.integration.ts`: stedssynk oppdaterer bare endrede timer, én
  e-post per time, uten duplikater ved ny kjøring, og nekter å deaktivere et
  sted som er i bruk.

Siste kjøring: **24 tester, 24 bestått**.

## E2E og tilgjengelighet

`npm run test:e2e` starter appen selv (eller bruker en som kjører på port 3000)
og kjører Playwright med `@axe-core/playwright` mot en seedet database:

```bash
DATABASE_URL='mysql://user:pass@127.0.0.1:3306/raadgiver' npm run db:migrate
DATABASE_URL='...' npm run db:seed
npm run test:e2e
```

Testene feiler på axe-brudd med alvorlighetsgrad `serious` eller `critical`
(WCAG 2.0/2.1 A og AA), og krever nøyaktig ett `h1` per offentlig side:

- `/`, `/ressurser`, `/personvern`, `/tilgjengelighet`, `/logg-inn` i
  desktopbredde
- `/` og `/logg-inn` i mobilbredde (390 × 844)
- Anonyme besøk på `/radgiver` og `/admin` sendes til `/logg-inn`

Siste kjøring: **8 tester, 8 bestått**. Se `docs/accessibility.md` for hva som
er rettet og hva som gjenstår som manuelle sjekker.

## Bygg og dokumentasjon

`npm run build` bygger uten database (dummy miljøvariabler er nok), og
`npm run docs:check-schema` feiler når en tabell eller kolonne i Drizzle-skjemaet
mangler i Mermaid-diagrammet i `docs/database.md`.
