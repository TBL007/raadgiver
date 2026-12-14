# Logg

Her finner du info om hvordan jeg har jobbet og logg for hva jeg har gjort

Arbeidet er delt i faser. Hver fase har en egen prompt i `dokumentasjon/prompts.md`, og commit-historikken i GitHub (68 commits) viser hva som ble levert i hver fase.

## Faseoversikt

| Fase        | Innhold                                                           | Dato            |
| ----------- | ----------------------------------------------------------------- | --------------- |
| Planlegging | Server, funksjonalitet, wireframes, paths, API, databasestruktur  | 07.12           |
| Server      | VM, brannmur, database, nginx, https, cron, e-post                | 08.12           |
| 1           | Prosjektoppsett, database, innlogging med e-postkode, seed, skall | 08.12           |
| 2           | Forside, booking, ressurser, tilgjengelighet                      | 09.12           |
| 2b          | Rettinger: datovalg, filtrering, innloggingskoder, admin-skript   | 11.12           |
| 3           | Administrere booking med privat lenke: avlys, endre, kalenderfil  | 11.12 til 13.12 |
| 4           | Pålitelig e-postutsending og planlagte jobber                     | 13.12           |
| 5           | Rådgiverområdet                                                   | 13.12           |
| 6           | Adminområdet, sikkerhet, tilgjengelighet og e2e-tester            | 13.12           |
| 7           | Levering: CI, deploy, produksjon, dokumentasjon                   | 14.12           |

## 07.12.2026

- Plannlegging av server oppset, nettside funksjonalitet, wireframes, paths,apis, database struktur

## 08.12.2026

- Oppset av vm(242) i proxmox pool 8, ubuntu-24.04.03-server, 40gb disk, 2 cores, 2gb ram, nettverkskort på vmbro3
- ![](/dokumentasjon/media/proxmox-oppset.png)
- ip 172.16.2.172 domene tb-raadgivning.katta-it.no
- satt opp automatic updates
- satt opp ufw med kun port 22,80,443
- satt opp mariadb med database booking og bruker bookingApp@localhost
- satt opp node js
- satt opp bruker booking for å kjøre appen tryggt
- satt opp nginx for https til node appen, og https certificate
- satt opp cron jobs for mails,reminders,cleanup av stale data
- satt opp gmail for e-post, brukte en jeg har brukt før

### Fase 1: Oppsett, database og innlogging

- Opprettet GitHub-repoet og la inn Next.js-oppsettet
- Databaseskjema, første migrering og databaseklient (Drizzle)
- Hjelpefunksjoner for Oslo-tid og privat lenke-token for å administrere en booking
- Innlogging med engangskode på e-post, og tilgangsvakter for rådgiver og admin
- Seed-data for utvikling: brukere, kategorier, steder og tilgjengelighet
- App-skall, innloggingsside og plassholdersider
- Dokumentasjon, designmanual og wireframes lagt inn i repoet

## 09.12.2026

### Fase 2: Publikt område og bookingflyt

- Utvidet databasen med rådgiverbeskrivelser, kategori på booking og ressurstabeller
- Tilpasset utseendet til skolens grafiske profil
- Tjenester for tilgjengelighet, booking og ressurser
- Forside, ressurside og kontoskall
- Seed med rådgiverinfo, tilgjengelighet og utvalgte ressurser
- Tester for tilgjengelighet, ressurser og validering av booking
- Dokumenterte fase 2, API-et og designreglene
- Ressurser lastes og filtreres

## 11.12.2026

### Fase 2b: Rettinger

- Valg av dato før starttidspunkt i bookingskjemaet
- Filtrering av ressurser i klienten, uten sidelasting
- Innloggingskoder sendes direkte med en gjenbrukt SMTP-tilkobling
- Skript for å opprette første admin ved ekte utrulling
- Rettet at første dato var forhåndsvalgt ved bufret tilgjengelighet

### Fase 3 (start): Administrere booking

- Nye felt for administrasjon av booking og ferdig utformede e-postinnhold i utboksen
- Norske e-posttekster for bekreftelse, endring og avlysning
- Administrere en booking med privat lenke: avlys og endre

## 13.12.2026

### Fase 3 (ferdig)

- Personlig side som viser og avlyser en booking, med riktig sted og rådgivertittel
- Last ned booking som kalenderfil (.ics)
- Endre time: skjemaet fylles ut og den gamle timen erstattes
- Tester for livssyklus, avlysning, endring og personlig side

### Fase 4: E-post og planlagte jobber

- Token for å administrere booking lagres kryptert, og e-post lages når den sendes
- Utsending av e-post fra kø med forsøk på nytt hvis noe feiler
- Cron-endepunkter sikret med hemmelighet og kun tilgjengelige fra serveren selv
- Forenklet helsesjekk
- Dokumenterte cron-tidsplan og enkel mysqldump-backup

### Fase 5: Rådgiverområdet

- Rådgiver ser kun egen innlogging og egne bookinger
- Egne bookinger med kalenderabonnement
- Ukentlig tilgjengelighet og unntak, med advarsel hvis endringen rammer eksisterende bookinger
- Velge og opprette kategorier
- Felles steder, med synkronisering til eksisterende bookinger
- Dokumenterte rådgiverrutene og la til tester for synkronisering

### Fase 6: Adminområdet, sikkerhet og tilgjengelighet

- Adminskall med tellere
- Alle bookinger med filter, handlinger og CSV-eksport
- Rådgiverkontoer, profiler og rekkefølge
- Kategorier, steder med bruksantall, ressurstemaer og ressurser
- Redigering av forsiden med trygge standardtekster
- Revisjonslogg med filter
- Sikkerhetshoder og CSP med nonce
- e2e-tester med Playwright og axe, og rettet kontrastfeil
- Utvidet seed med faste bookinger, utboks og historikk

## 14.12.2026

### Fase 7: Levering

- GitHub Actions, maler og ignorering av backupfiler
- Deploy-skript, kopier av serverskriptene i repoet og sjekk av miljøvariabler i produksjon
- Kontrollerte at dokumentasjonen stemmer med skjema og ruter, og ferdigstilte README
- La inn underlag til rapporten
- Krypteringsnøkkel lagt til i GitHub-miljøet for CI, og merget pull request #1 fra `development`

### Utrulling på serveren

- Lastet prosjektet ned til serveren og flyttet det til `/opt/booking/app`
- Bygget appen som bruker `booking` (nologin, `sudo -u booking`)
- Miljøvariabler i `/etc/booking/booking.env` (chmod 600), lest av systemd med `EnvironmentFile`
- Opprettet systemd-tjenesten `booking.service` som kjører på `127.0.0.1:3000` bak nginx
- Opprettet første admin-bruker med `npm run admin:create`
- Kopierte `callCron.sh` og `backupDb.sh` til `/usr/local/bin` som root-eide filer
- Testet cron-endepunktene manuelt: `send-outbox` sendte 3 e-poster, `queue-reminders` kjørte uten feil
- Testet databasebackup: fil på 24 KB i `/var/backups/booking`
- Satt opp cron i root sin crontab: `send-outbox` hvert minutt, `queue-reminders` hvert 5. minutt, `cleanup` søndag 03:15, backup hver natt 02:30
- Endret backupskriptet til å lese tilkoblingen fra `DATABASE_URL`
- Skrev serverdokumentasjon, API- og databaseoversikt og ER-diagram (`database-schema.png`)

### Problemer og løsninger

| Problem                                      | Årsak                                     | Løsning                                                                    |
| -------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------- |
| `This account is currently not available`    | `booking` har `nologin`                   | `sudo -u booking ...`                                                      |
| `Missing required environment variables`     | Next.js leser ikke `booking.env`          | `EnvironmentFile=` i systemd, `source` ved manuell kjøring                 |
| `EACCES: mkdir .next/cache/images`           | `.next` eid av root                       | `chown -R booking:booking`                                                 |
| `Could not find a production build`          | Byggmappen fulgte ikke med flyttingen     | Bygget på nytt i `/opt/booking/app`                                        |
| `DATABASE_URL is not set` ved `admin:create` | Manuelle skript får ikke tjenestens miljø | Lastet inn `booking.env` før kommandoen                                    |
| Backupfiler på ca. 500 byte                  | Tomme dumper fra før                      | Sjekket at ny backup er flere KB og fant ut hvilken gammel jobb som kjørte |
