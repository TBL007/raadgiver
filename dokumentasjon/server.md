# Serverdokumentasjon: Rådgivningsbooking

- VM 242 i Proxmox pool 8, Ubuntu 24.04.3 Server, 40 GB disk, 2 kjerner, 2 GB RAM, nettverkskort på vmbro3
- ![](/dokumentasjon/media/proxmox-oppset.png)
- IP 172.16.2.172, domene tb-raadgivning.katta-it.no
- Automatiske oppdateringer er satt opp
- ufw er satt opp med kun port 22, 80 og 443
- MariaDB med database `booking` og bruker `bookingApp@localhost`
- Node.js er installert
- Appen kjører som egen bruker `booking` (nologin) for sikkerhet
- nginx som reverse proxy med https og sertifikat (Let's Encrypt)
- Cron-jobber for e-post, påminnelser, opprydding og backup

# Struktur

| Sti                                         | Innhold                                     |
| ------------------------------------------- | ------------------------------------------- |
| `/opt/booking/app`                          | Appen (kildekode og bygg)                   |
| `/etc/booking/booking.env`                  | Miljøvariabler og hemmeligheter (chmod 600) |
| `/etc/systemd/system/booking.service`       | systemd-tjeneste                            |
| `/usr/local/bin/callCron.sh`, `backupDb.sh` | Cron-skript (root-eide kopier)              |
| `/var/backups/booking`                      | Databasebackup                              |

# systemd

```ini
[Unit]
Description=Booking app (Next.js)
After=network.target mariadb.service

[Service]
User=booking
WorkingDirectory=/opt/booking/app
EnvironmentFile=/etc/booking/booking.env
ExecStart=/opt/booking/app/node_modules/.bin/next start -H 127.0.0.1 -p 3000
Restart=always
RestartSec=5
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

# nginx

Proxy fra https til appen på `127.0.0.1:3000`. Sertifikat fornyes automatisk av certbot.

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

# cron

```cron
* * * * * /usr/local/bin/callCron.sh send-outbox >/dev/null 2>>/var/log/booking-cron.log
*/5 * * * * /usr/local/bin/callCron.sh queue-reminders >/dev/null 2>>/var/log/booking-cron.log
15 3 * * 0 /usr/local/bin/callCron.sh cleanup >/dev/null 2>>/var/log/booking-cron.log
30 2 * * * /usr/local/bin/backupDb.sh >>/var/log/booking-cron.log 2>&1
```

- `send-outbox`: sender e-post hvert minutt
- `queue-reminders`: køer påminnelser hvert 5. minutt
- `cleanup`: rydder gamle data hver søndag 03:15
- `backupDb.sh`: databasebackup hver natt 02:30, eldre enn 30 dager slettes

# Oppdatere appen

```bash
cd /opt/booking/app
sudo -u booking git pull
sudo -u booking npm install
sudo -u booking bash -c 'set -a; source /etc/booking/booking.env; set +a; npm run build'
sudo systemctl restart booking
```

# Logger

```bash
sudo journalctl -u booking -f
sudo tail -f /var/log/booking-cron.log
```
