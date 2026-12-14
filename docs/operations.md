# Drift

Dette dokumentet beskriver de planlagte jobbene appen trenger i produksjon, og
hvordan de kjøres trygt på Ubuntu-serveren. Hemmeligheter ligger i miljøfiler på
serveren og skal aldri inn i repoet.

## Planlagte jobber

| Jobb | Endepunkt | Intervall | Hva den gjør |
| --- | --- | --- | --- |
| E-postkø | `POST /api/cron/send-outbox` | hvert minutt | Sender due e-poster, prøver på nytt ved feil og hopper over e-post som ikke lenger er relevant |
| Påminnelser | `POST /api/cron/queue-reminders` | hvert 5. minutt | Sikkerhetsnett som legger inn påminnelse for timer som mangler en |
| Opprydding | `POST /api/cron/cleanup` | ukentlig | Sletter timer eldre enn `RETENTION_MONTHS`, gammel e-posthistorikk, utløpte sesjoner og påloggingskoder |
| Sikkerhetskopi | `mysqldump` via cron | hver natt | Tar en `mysqldump` av databasen til en fil utenfor repoet |

Sending av bekreftelse skjer også i bakgrunnen rett etter at en bestilling er
committet. Cron-jobben er sikkerhetsnettet, ikke eneste vei til sending, så en
feilet bakgrunnskjøring blir tatt med på neste minutt.

## Hemmelighet og tilgang

Alle `/api/cron/*`-rutene krever headeren `x-cron-secret` med verdien fra
`CRON_SECRET`. Rutene svarer 404 når headeren mangler, når verdien er feil, når
`CRON_SECRET` ikke er satt, eller når forespørselen kommer fra en annen adresse
enn loopback. Next.js fyller inn `x-forwarded-for` også for lokale kall, så
sjekken ser på adressen i headeren: alle oppføringer må være `127.0.0.1` eller
`::1`. Et kall som har gått gjennom nginx fra internett har klientadressen der og
avvises, også når noen prøver å forfalske `X-Forwarded-For: 127.0.0.1`, fordi
nginx legger den ekte adressen etter. nginx skal derfor ikke proxy-e
`/api/cron/` videre, og brannmuren skal ikke åpne for ruten utenfra.

Del hemmeligheten med cron uten å skrive den i crontab-filen. Legg den i en fil
bare root kan lese, for eksempel `/etc/raadgiver/cron.env`:

```bash
CRON_SECRET=<verdi fra .env>
```

## crontab

`crontab -e` for tjenestebrukeren eller root:

```cron
# E-postkøen: hvert minutt
* * * * * set -a; . /etc/raadgiver/cron.env; set +a; curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" http://127.0.0.1:3000/api/cron/send-outbox >/dev/null

# Påminnelser: hvert 5. minutt
*/5 * * * * set -a; . /etc/raadgiver/cron.env; set +a; curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" http://127.0.0.1:3000/api/cron/queue-reminders >/dev/null

# Opprydding: søndag kl. 03.15
15 3 * * 0 set -a; . /etc/raadgiver/cron.env; set +a; curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" http://127.0.0.1:3000/api/cron/cleanup >/dev/null

# Sikkerhetskopi: hver natt kl. 02.30
30 2 * * * mysqldump --single-transaction --defaults-extra-file=/etc/raadgiver/backup.cnf raadgiver | gzip > /var/backups/raadgiver/raadgiver-$(date +\%F).sql.gz
```

`/etc/raadgiver/backup.cnf` inneholder databasebruker og passord og skal ha
rettigheter `600`. Mappen `/var/backups/raadgiver` bør ligge utenfor repoet og
rotasjon av gamle filer bør settes opp, for eksempel med `logrotate`.

`-f` gjør at curl gir en feilkode ved HTTP-feil, så feilede kjøringer havner i
cron-loggen. Svarene er små JSON-objekter med antall, for eksempel
`{"claimed":2,"sent":2,"skipped":0,"failed":0,"retried":0,"aborted":false}`.

## Miljøvariabler som påvirker driften

| Variabel | Betydning |
| --- | --- |
| `TOKEN_ENCRYPTION_KEY` | 32 tilfeldige byte, base64. Krypterer den personlige lenken som brukes i påminnelser og stedsendringer |
| `RETENTION_MONTHS` | Hvor lenge timer beholdes før opprydding. Standard er 12 |
| `OUTBOX_AUTO_SEND` | Sett til `false` for å slå av bakgrunnssending, for eksempel i tester |
| `CANCEL_DEADLINE_HOURS` | Hvor mange timer før timen eleven ikke kan endre eller avbestille |
| `CRON_SECRET` | Delt hemmelighet for `/api/cron/*` |

`TOKEN_ENCRYPTION_KEY` må være satt i produksjon. Appen sjekker nøkkelen ved
oppstart og nekter å starte uten den. Nøkkelen kan ikke byttes uten videre: gamle
bestillinger får da ingen lenke i e-posten, og teksten «Bruk lenken i
bekreftelsen din.» brukes i stedet. Selve bestillingen og avbestilling virker
fortsatt, fordi oppslag bruker hashen. Ved planlagt bytte av nøkkel må
eksisterende `booking.manageTokenEnc` re-krypteres først.

## Overvåking

- `GET /api/health` svarer `{ "status": "ok" }` når databasen svarer, ellers 503
  med `{ "status": "error" }`. Rutinen logger detaljer på serveren.
- Feilede kjøringer av e-postkøen logges med `[outbox]` eller `[cron]` i
  journalen. En SMTP-innloggingsfeil eller Gmail sin dagskvote stopper kjøringen
  og lar radene stå som `pending`, slik at de ikke brenner opp fem forsøk.
- E-post som har feilet fem ganger får `status = 'failed'` og `lastError` med
  feilkoden. `lastError` inneholder aldri mottakeradresse eller innhold.

## Manuell kjøring

Under utvikling kan du kalle rutene direkte. Uten `x-forwarded-for` regnes kallet
som lokalt:

```bash
curl -X POST -H "x-cron-secret: $CRON_SECRET" http://localhost:3000/api/cron/send-outbox
curl -X POST -H "x-cron-secret: $CRON_SECRET" http://localhost:3000/api/cron/queue-reminders
curl -X POST -H "x-cron-secret: $CRON_SECRET" http://localhost:3000/api/cron/cleanup
```

Uten Gmail-innstillinger skriver `sendMail` innholdet til terminalen i
utvikling, slik at flyten kan testes uten e-postkonto.
