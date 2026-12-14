# Refleksjon over planlegging, resultat, arbeidsmetode og valg tatt

## Planlegging

Jeg planlagte ganske bra tok kanskje for meg et litt stort prosjekt i forhold til hva kravene til oppgaven var og ville ha planlagt bla design og dataflyt mer nøye hvis jeg hadde tid. Tok meg hele mandag for å grundig planlegge værktøy og specs til siden og serveren.

## værktøy og valg

### Rammeverk

jeg valgte å bruke next.js siden det har gode libraries for auth, intregreres godt med designsystemet sine bibliotek, har lite server belastning pga at det har mulighet for serverless apis som bare kjører når trengs, kunne i stedet for ha kjørt en vanelig statefull node server med vite til frontend for å ungå å måtte kjøre cron jobs for reminders av timer men next.js har alt i ett og er derfor enklere å jobbe med når jeg har god erfaring med det fra før.

### auth

valgte å bruke betterauth biblioteket for auth til prosjektet ettersom det intregreres enkelt med 2-fa e-post og evt feide hvis dette prosjektet faktisk skulle bli brukt. valgte også å ikke intregrere egne passord og i stedetfor bare bruke e-post når jeg tenker innlogingen ikke er en så viktig del av prosjektet.

### design

valgte å basere designet på [design systemet](https://designsystemet.no) fordi det har såpass mange prebuilt komponenter med gode ux og uu regler og instruksjoner som jeg synest ser bra ut og som da gjør frontend jobben mye enklere og bedre. kjørte dette i samspill med design manuallen til innlandetfylke og logene til katta

### KI

jeg valgte å bruke mye ki på dette prosjektet, tror nesten ikke jeg har skrevet en linje med kode selv. Dette er fordi jeg tenker at for å utføre et såpass stort prosjekt med et bra resultat på så kort tid har jeg rett og slett ikke tid til å gjøre noe selv og at KI kan og har gjort en bra jobb med å bruke de værktøyene og følge instruksene jeg ga den. Jeg brukte opencode med deepseek flash v4.1 for grunnarbeidet (phase 1-2) og subQ savant 1.4 av Subquadratic for resten. brukte lange detaljerte prompts lagd i samkjør med claude for å få inn alle detaljene

### database

valgte å bruke mariadb ettersom at det er standard for ubuntu server og har god støtte for alt prosjektet trenger.

## arbeidsmetode

[se logg](/dokumentasjon/logg.md)

jobbet altid i samkjør med claude og opencode som sakt var det ikke noe selvskreven kode men jeg gikk gjennom alt etter hver fase og har derfor fortsatt god forsåelse over dataflyt i og oppset av prosjektet. var litt kjedlig måte å jobbe på synest jeg selv og at man ikke får samme eierskapen og forståelsen man har når man skriver koden selv. men å jobbe mer med agentisk koding er nok greit for prøver og jeg har lært mer om hvordan man bør prompte og bruke agents.md. jobbet ganske jevnt tror jeg startet på server delen først for å ha det satt opp også kjørte på med selve appen.

## resultat

Dette er nok det største prosjektet jeg noensinne har gjort, har 165 unit tests + wcag smoke test med axe-playwright. Å for engangs skyld er jeg ganske fornøyd med designet også. fikk til all funksjonalitet jeg hadde lyst til å få til, booking, e-post reminder med mulighet for endringer og avbestilling, fullt admin for håndtering av timer og rådgivere. men jeg mener jeg har tatt et litt for stort prosjekt i forhold til tiden

## ting jeg kunne gjort annerledes

1. tatt et mindre omfang for prosjektet

det endte opp med å bli ca 50 000 linjer kode og jeg har ikke skrevet en eneste av de. det har gitt meg mindre innsyn i hvordan prosjektet funker og data behandles en det jeg pleier å ha

2. tatt meg litt mer tid til å forså prosjektet
   da spesielt data flytten, jeg har godt overblikk men som sakt jeg vil vite alt

# annen dokumentasjon

- [serveren](/dokumentasjon/server.md)
- [bruker flow](/dokumentasjon/flow.md)
- [sikkerhet](/dokumentasjon/sikkerhet.md)
