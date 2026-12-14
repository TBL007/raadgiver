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
