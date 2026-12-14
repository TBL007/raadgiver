# Design

Prototypen skal se ut som en side fra Innlandet fylkeskommune, med
Hamar katedralskole sine profileringsfarger. Designsystemet
(`@digdir/designsystemet-react`) er grunnlaget. Egendefinert CSS skal bare brukes
når Designsystemet ikke dekker behovet.

## Profil

| Rolle | Farge | Bruk |
| --- | --- | --- |
| Profilgrønn | `#009d4f` | Aksenter, rammer, ikoner, store overskrifter |
| Mørkegrønn | `#005850` | Fylte knapper og flater med hvit tekst |
| Lys grå | `#cfd2d3` | Bakgrunn og skillelinjer |
| Mellomgrå | `#6f7271` | Dempet tekst |
| Mørk grå | `#3d4543` | Brødtekst og overskrifter |

Sekundærfargene fra profilen (gul, blå, fiolett, plomme, karmosin, lime, lilla,
lys blå og rosa) brukes sparsomt, aldri som eneste tegn på tilstand.

Hvit tekst på `#009d4f` gir bare omtrent 3,5:1 kontrast og oppfyller ikke WCAG AA
for vanlig tekst. Derfor bruker fylte flater `#005850`. Lenker er `#005850` på
hvit bakgrunn.

### Kontrastmål

Regnet mot WCAG 2.1: AA krever 4,5:1 for vanlig tekst, 3:1 for stor tekst og
grafiske elementer.

| Kombinasjon | Kontrast | Vurdering |
| --- | --- | --- |
| `#005850` på hvit | 8,36:1 | AA og AAA |
| Hvit på `#005850` | 8,36:1 | AA og AAA |
| `#00392f` på hvit | 12,91:1 | AAA |
| `#009d4f` på hvit | 3,54:1 | Bare stor tekst og grafikk |
| Hvit på `#009d4f` | 3,54:1 | Bare stor tekst og grafikk |
| `#3d4543` på hvit | 9,86:1 | AAA |
| `#6f7271` på hvit | 4,86:1 | AA for vanlig tekst |
| `#cfd2d3` på hvit | 1,52:1 | Bare dekorative kanter |
| `#b42318` på `#fef0ef` | 5,92:1 | AA |
| `#8a5a00` på `#fff7e5` | 5,56:1 | AA |
| `#0055b8` på `#e5f1f8` | 6,11:1 | AA |
| `#045031` på `#eef7f1` | 8,74:1 | AAA |

## Typografi

- Brødtekst: Roboto.
- Overskrifter: Roboto Slab.
- Begge lastes med `next/font/google` i `src/app/layout.tsx`, og
  `--ds-font-family` peker på dem i `src/styles/theme.css`.

## Form

Kuttet hjørne er et kjennetegn fra profilen. Det brukes bare på hero, den
sosialpedagogiske boksen og boksen «Ledige tider». Det skal aldri ligge på et
element som kan få tastaturfokus, fordi den klipte kanten gjør fokusringen
vanskelig å se.

## Logo

- Filene ligger i `public/brand/` (`hamar-katedralskole.svg` og `.png`).
- Bare `src/components/BrandLogo.tsx` refererer til dem.
- Alt-teksten er alltid «Hamar katedralskole».
- Logoen brukes som den er: ikke ny farge, ikke beskjæring, og ikke oppå et
  urolig bilde.

## Ikoner

Ikonpakken er `iconoir-react`, med rene linjeikoner i samme stil. De markerer
handlinger (blyant, søppelbøtte, kalender), status (klokke, avkryssing, kryss)
og navigasjon (piler, meny). Ikoner er `aria-hidden` når teksten ved siden av
sier det samme, og får `aria-label` bare når de står alene i en knapp.

## Struktur per side

### Forside

1. Hero med `h1` «Utdannings- og yrkesrådgiver», kort ingress og to knapper.
2. «Slik får du veiledning» med tre steg.
3. «Hva kan vi hjelpe deg med?» med fem kort.
4. Sosialpedagogisk boks: «Trenger du noen å snakke med?».
5. «Rådgivere» med ett kort per rådgiver.
6. «Bestill time»: rådgiver, kategori og lengde til venstre og ledige tider til
   høyre, deretter grunn, navn og e-post. Ledige tider velges datoførst: en
   datostripe med sju dager om gangen og «Forrige uke»/«Neste uke», og deretter
   kompakte tidsbrikker for den valgte datoen. Dager uten tider er deaktiverte
   og merket med teksten «Ingen ledige tider».
   Med `?erstatter=<token>` starter skjemaet i endringsmodus: opplysningene fra
   den gamle timen hentes og fylles inn, og en melding over skjemaet sier at den
   gamle timen avbestilles først når den nye er lagret. «Avbryt endring» slår av
   modusen uten å endre adressen.
7. «Kontakt oss» med telefon, e-post og besøksadresse.

### Ressurser

1. `h1` «Ressurser og nyttige lenker».
2. Fire stegkort: utforske, sjekke frister, snakke med rådgiver og søke.
3. Søkefelt og temaknapper. Filtreringen skjer i nettleseren mens eleven skriver,
   uten at adressen endres eller feltet mister fokus.
4. Antall treff i et `aria-live`-område og «Nullstill filter» når et filter er
   aktivt.
5. Ressurskort med temamarkering, tittel, beskrivelse og ekstern lenke.

Tomt søk viser «Fant ingen ressurser. Prøv et annet søk.». Alle eksterne lenker
åpnes i ny fane med `rel="noopener noreferrer"`.

### Timen din (`/time/[token]`)

Smal, sentrert spalte på maks 680 px. Overskriften er «Din time hos {rådgiver}»,
og detaljene viser tid, lengde, rådgiver med tittel, kategori, sted og grunn.

Tilstanden avgjør hva som vises:

- **Kommende:** grønn banner med hvit tekst når `?ny=1`, og knappene «Legg til i
  kalender», «Endre time» og «Avbestill time». En hjelpetekst sier at endring og
  avbestilling er mulig frem til fristen i `CANCEL_DEADLINE_HOURS`.
- **Låst:** nøytral melding om at fristen er passert, med telefonnummer. Bare
  kalenderknappen er aktiv.
- **Avbestilt:** banner med `role="status"`, ingen kalenderknapp, og lenken
  «Bestill ny time» til `/#bestill`.
- **Endret:** melding om at timen er flyttet og at ny lenke ligger i e-posten.
- **Gjennomført:** melding om at timen er gjennomført, uten handlingsknapper.

Avbestilling bruker Designsystemets `Dialog`, som bygger på det innebygde
`<dialog>`-elementet med `showModal`. Dialogvinduet har fokusfelle, lukkes med
Esc, og fokus går tilbake til knappen som åpnet det. Etter avbestilling bytter
siden til avbestilt-tilstanden i komponenttilstand, uten omlasting og uten at
adressen endres.

### Rådgiver og admin

Eget skall med sidepanel til venstre og innhold til høyre. Aktiv side markeres
med `aria-current="page"`. Sidene krever riktig rolle på serveren.

## Tilgjengelighet

- `<html lang="nb">`, tydelig overskriftshierarki og landemerker.
- «Hopp til innhold» og «Hopp til meny» som første fokuserbare elementer.
- Synlig fokus, også på klipte flater.
- Alle skjemafelt har ledetekst. Feil vises både i et oppsummeringsfelt med
  lenker til feltene og ved feltet.
- Status vises med tekst og `role="status"`, ikke bare farge.
- Bevegelse respekterer `prefers-reduced-motion`.

## Responsivt

Løsningen er bygget fra telefonbredde og opp. Rådgiverkortene blir en vannrett
rulleliste på små skjermer. Bestillingsskjemaet legger tidskolonnen under
feltene på små skjermer, og sidepanelet i rådgiver- og admin-skallet legges over
innholdet.
