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

Smal, sentrert spalte. Ved `?ny=1` vises en grønn statusbanner med
`role="status"`. Overskriften er «Din time hos {rådgiver}», og detaljene viser
tid, rådgiver, kategori, sted, grunn og status. Knappene for kalender, endring og
avbestilling er deaktiverte plassholdere i denne fasen.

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
