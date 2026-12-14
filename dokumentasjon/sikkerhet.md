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
