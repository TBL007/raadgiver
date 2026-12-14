# Brukerflyt

## Elev (ingen konto)

```mermaid
flowchart TD
    A["Forside"] --> B["Velg rådgiver og kategori"]
    B --> C["Velg varighet (15, 30 eller 45 min), dato og tid"]
    C --> D["Fyll inn navn, e-post og grunn"]
    D --> E{"Gyldig og ledig?"}
    E -- Nei --> C
    E -- Ja --> F["Booking lagres og tiden reserveres"]
    F --> G["Bekreftelse på e-post med privat lenke og kalenderfil"]
    G --> H["Påminnelse 24 timer før"]
    G --> I["Privat side /time/lenke"]
    I --> J["Se detaljer og last ned kalenderfil"]
    I --> K["Endre tid"]
    I --> L["Avlys"]
    K --> C
    H --> M["Timen gjennomføres"]
    M --> N["Opplysningene slettes etter 12 måneder"]
```

- Eleven trenger ikke konto. Den private lenken i e-posten er tilgangen til timen.
- Avlysning og endring er mulig til 2 timer før timen.
- Lenken slutter å virke 7 dager etter at timen er over.
- Påminnelse sendes bare hvis det er minst én time igjen til den skal gå ut.
- Når en time endres, erstattes den gamle, og påminnelser for den gamle timen hoppes over.

## Rådgiver og admin

```mermaid
flowchart TD
    A["Logg inn"] --> B["Skriv inn e-post"]
    B --> C["Engangskode på e-post (6 siffer, gyldig i 10 min)"]
    C --> D{"Riktig kode?"}
    D -- Nei --> C
    D -- Ja --> E{"Rolle"}
    E -- Rådgiver --> F["/radgiver: egne bookinger, tilgjengelighet, kategorier, steder, kalenderabonnement"]
    E -- Admin --> G["/admin: alle timer, rådgivere, kategorier, steder, ressurser, forsideinnhold, logg"]
```

- Det finnes ingen registrering. Kontoer opprettes av admin eller med `npm run admin:create`.
- Økten varer i 8 timer.

## Planlagte jobber (serveren)

| Jobb              | Når             | Hva                                                                                |
| ----------------- | --------------- | ---------------------------------------------------------------------------------- |
| `send-outbox`     | hvert minutt    | Sender e-post fra køen                                                             |
| `queue-reminders` | hvert 5. minutt | Legger påminnelser i køen                                                          |
| `cleanup`         | søndag 03:15    | Sletter timer eldre enn 12 måneder, gammel e-posthistorikk, utløpte økter og koder |
| backup            | hver natt 02:30 | Databasedump, filer eldre enn 30 dager slettes                                     |

# Sikkerhetstiltak

## Innlogging og tilgang

| Tiltak                            | Detaljer                                                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Engangskode i stedet for passord  | 6 siffer, gyldig i 10 minutter, maks 5 forsøk, lagres hashet                                               |
| Ingen offentlig registrering      | Ukjente e-postadresser får samme svar som kjente, så man kan ikke finne ut hvem som har konto              |
| Lik responstid                    | E-posten med koden sendes uten å vente på svaret, så tiden avslører ikke om adressen finnes                |
| Rate limit på koder               | 3 per minutt per IP og 3 per minutt per e-postadresse, i tillegg 100 forespørsler per 10 sekunder generelt |
| Rollesjekk på serveren            | Rådgiver og admin avgjøres av økten i hver side og hvert API-kall, ikke av nettleseren                     |
| Rolle kan ikke settes av klienten | Feltet `role` tar ikke imot input                                                                          |
| Kortvarige økter                  | 8 timer, fornyes hver time                                                                                 |
| Beskyttede områder                | `/radgiver` og `/admin` sender uinnloggede til innlogging                                                  |

## Elevens data og lenke

| Tiltak                            | Detaljer                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| Sterkt token                      | 32 tilfeldige byte, URL-sikkert                                                     |
| Token lagres ikke i klartekst     | SHA-256-hash brukes til oppslag, kopien for påminnelser er kryptert med AES-256-GCM |
| Lenken utløper                    | 7 dager etter timen                                                                 |
| Dataminimering                    | Kun navn, e-post, grunn og tidspunkt lagres                                         |
| Sletting                          | Timer slettes 12 måneder etter at de var, beskrevet på personvernsiden              |
| Ingen personopplysninger i logger | Feilmeldinger og `lastError` inneholder ikke e-post eller koder                     |
| Revisjonslogg                     | Hvem gjorde hva i adminområdet, lesbar for admin                                    |

## Booking og e-post

| Tiltak                              | Detaljer                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| Ingen dobbeltbooking                | Primærnøkkel på `bookingSlot` (rådgiver og 15-minuttersslot), transaksjon       |
| Validering av all input             | Zod på server for skjema, rute- og søkeparametre, med lengdegrenser             |
| Trygg e-postkø                      | `SELECT ... FOR UPDATE SKIP LOCKED` hindrer at to kjøringer sender samme e-post |
| Retry                               | Mislykkede e-poster prøves på nytt                                              |
| Ventende e-post sjekkes             | Påminnelser og endringer for avlyste timer hoppes over                          |
| Innloggingskoder lagres ikke i køen | De sendes direkte                                                               |
