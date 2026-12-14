# Deployment

Kort og faktisk oversikt over hvordan appen kjører på serveren, og hvordan du
oppdaterer den. Hemmeligheter står i miljøfiler på serveren, aldri i repoet.

## Serveren

- Ubuntu med Node.js 22 eller nyere.
- MariaDB lokalt på samme maskin.
- nginx som HTTPS-reverseproxy mot `127.0.0.1:3000`.
- systemd-tjenesten `booking` kjører `npm run start`.
- cron for e-postkø, påminnelser, opprydding og nattlig sikkerhetskopi (se
  `docs/operations.md`).
- ufw slipper bare inn SSH, HTTP og HTTPS. Port 3000 og `/api/cron/` er ikke
  åpne utenfra.

## Miljøvariabler

Navnene og betydningen finnes i `.env.example` og i tabellen i README. Kort:

| Variabel | Betydning |
| --- | --- |
| `APP_BASE_URL`, `BETTER_AUTH_URL` | Offentlig base-URL for lenker og auth |
| `BETTER_AUTH_SECRET` | Hemmelighet for sesjoner og engangskoder |
| `DATABASE_URL` | MariaDB-tilkobling |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Gmail-kontoen som sender e-post |
| `TOKEN_ENCRYPTION_KEY` | Krypterer den personlige lenken i e-post |
| `CRON_SECRET` | Delt hemmelighet for `/api/cron/*` |
| `RETENTION_MONTHS` | Hvor lenge timer beholdes (standard 12) |
| `CANCEL_DEADLINE_HOURS` | Frist for å endre eller avbestille |

I produksjon ligger de i `/etc/booking/booking.env`, som leses av systemd og av
`scripts/deploy.sh`. Appen nekter å starte når en påkrevd variabel mangler, og
når `TOKEN_ENCRYPTION_KEY` er ugyldig (`src/instrumentation.ts`).

## Oppdatere appen

```bash
# på serveren, som appbrukeren:
cd /srv/booking        # eller der appen er sjekket ut
./scripts/deploy.sh
```

Skriptet henter siste kode, kjører `npm ci`, laster miljøfilen, bygger, kjører
migreringer, restarter `booking` og sjekker `GET /api/health`. Det stopper med en
feilmelding hvis helsesjekken ikke svarer `{"status":"ok"}`.

`npm run build` bruker `next build`, og produksjon starter med `npm run start`
(`next start`) på `127.0.0.1:3000` bak nginx. Ingen ekstra `output`-innstilling er
nødvendig.

## Første administrator

```bash
set -a; . /etc/booking/booking.env; set +a
npm run admin:create
```

Skriptet oppretter eller oppgraderer en administrator med den e-postadressen du
oppgir. Flere administratorer kan legges til i adminområdet.

## Logg

```bash
journalctl -u booking -n 100 --no-pager   # appen
journalctl -u booking -f                 # følg live
journalctl -u nginx                      # nginx
tail -f /var/log/syslog | grep CRON       # cron
```

E-postfeil logges med `[outbox]`, cronfeil med `[cron]`. Feilmeldinger
inneholder aldri mottakeradresse eller e-postinnhold.

## Gjenopprette en sikkerhetskopi

```bash
# 1. Stopp appen så ingenting skriver mens du gjenoppretter
sudo systemctl stop booking

# 2. Legg inn siste dump
gunzip -c /var/backups/booking/raadgiver-2026-12-14.sql.gz | mariadb raadgiver

# 3. Start appen og sjekk
sudo systemctl start booking
curl -fsS http://127.0.0.1:3000/api/health
```

Dumpene lages av `scripts/server/backupDb.sh` (månedlig rotasjon etter
`KEEP_DAYS`). Test gjenoppretting i en egen database før du gjør det i
produksjon.
