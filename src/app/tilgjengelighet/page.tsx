import { Heading, Paragraph } from "@digdir/designsystemet-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export const metadata: Metadata = {
  title: "Tilgjengelighet",
};

export default function AccessibilityPage() {
  return (
    <>
      <Breadcrumbs items={[{ label: "Tilgjengelighet" }]} />

      <div className="narrow-page">
        <Heading level={1} data-size="xl">
          Tilgjengelighet
        </Heading>

        <Paragraph>
          Dette er en del av skoleprototypen, ikke en offisiell
          tilgjengelighetserklæring.
        </Paragraph>

        <Heading level={2} data-size="md">
          Tiltak i prototypen
        </Heading>
        <ul>
          <li>
            Alle sider kan brukes med tastatur, og fokus er synlig.
          </li>
          <li>
            Farger er valgt med tilstrekkelig kontrast. Fylte flater bruker
            mørkegrønn med hvit tekst, fordi hvit tekst på den lyse grønne
            profilfargen ikke gir god nok kontrast.
          </li>
          <li>
            Siden har språkmarkering <code>lang=&quot;nb&quot;</code>, tydelig
            overskriftsstruktur, landemerker og ledetekster på alle skjemafelt.
          </li>
          <li>
            Status vises ikke bare med farge. Bekreftelser og feil har også tekst
            og, der det er relevant, <code>role=&quot;status&quot;</code>.
          </li>
          <li>
            Bevegelse er begrenset, og animasjoner slås av når brukeren har valgt
            redusert bevegelse.
          </li>
        </ul>

        <Heading level={2} data-size="md">
          Meld fra om problemer
        </Heading>
        <Paragraph>
          Oppdager du noe som er vanskelig å bruke, kan du{" "}
          <Link href="mailto:post.hamar.katedralskole@innlandetfylke.no">
            sende e-post til skolen
          </Link>
          . Skriv gjerne hvilken side det gjelder og hva som ikke fungerer.
        </Paragraph>
      </div>
    </>
  );
}
