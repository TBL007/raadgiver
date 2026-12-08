# Logg

Her finner du info om hvordan jeg har jobbet og logg for hva jeg har gjort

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
