# Tilgjengelighet

## Automatiske sjekker

`npm run test:e2e` kjører Playwright med `@axe-core/playwright` mot en kjørende
app med seedet database. Testene feiler på axe-brudd med alvorlighetsgrad
`serious` eller `critical` (WCAG 2.0/2.1 A og AA) og krever nøyaktig ett `h1`
per offentlig side:

- `/`, `/ressurser`, `/personvern`, `/tilgjengelighet` og `/logg-inn`
  i desktopbredde
- `/` og `/logg-inn` i mobilbredde (390 × 844)
- Anonyme besøk på `/radgiver` og `/admin` sendes til `/logg-inn`

## Rettet i denne runden

- Handlingsknappen i toppmenyen (`.site-nav__cta`) brukte hvit tekst på
  `#009d4f`, som ikke gir tilstrekkelig kontrast. Den bruker nå mørkegrønn
  `#005850` med hvit tekst.
- Lenker inne i løpende tekst understrekes, slik at farge ikke er eneste
  kjennetegn (`link-in-text-block`).
- CSP-en tillater `'unsafe-eval'` bare i utviklingsmodus, fordi React bruker
  `eval()` til feilsøking der. Produksjon har nonce-basert CSP uten
  `unsafe-inline` for skript.

## Kjente begrensninger

- E2E-suiten dekker de offentlige sidene og innloggingsvakten. Flytene for
  bestilling, avbestilling, endring, rådgiverinnlogging med engangskode og
  adminlisten krever en kjørende database med seed og testes fortsatt manuelt.
- Zoom til 200 % er ikke automatisert. Sjekk det manuelt i nettleseren.

## Manuelle sjekker

Gjort:

- Tastaturnavigasjon gjennom skjemaer, tabeller og dialoger: dialogene bruker
  nettleserens `<dialog>` med `showModal()`, så fokus fanges, Esc lukker, og
  fokus går tilbake til utløseren.
- `aria-live` på resultattelling og statusmeldinger, `aria-sort` på sorterbare
  kolonner og `aria-pressed` på periode- og statusknapper.
- Mobilbredde 390 px på forsiden og innloggingssiden via axe-testen.

Gjenstår å sjekke for hånd:

- Zoom til 200 % på alle sider.
- Skjermleser (NVDA eller VoiceOver) på bestillingsflyten og rådgiverområdet.
- Berøringsmål under 44 px: knappene i Designsystemet er dimensjonert for dette,
  men ikonknappene for sortering opp/ned bør måles i nettleseren.
