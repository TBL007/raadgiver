import { Heading, Paragraph } from "@digdir/designsystemet-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export const metadata: Metadata = {
  title: "Personvern",
};

export default function PrivacyPage() {
  return (
    <>
      <Breadcrumbs items={[{ label: "Personvern" }]} />

      <div className="narrow-page">
        <Heading level={1} data-size="xl">
          Personvern
        </Heading>

        <Heading level={2} data-size="md">
          Dette er en skoleoppgave
        </Heading>
        <Paragraph>
          Nettsiden er en prototype laget som en del av en skoleoppgave. Den er
          ikke den offisielle nettsiden til Hamar katedralskole, og opplysningene
          du legger inn skal ikke brukes til reell timebestilling.
        </Paragraph>

        <Heading level={2} data-size="md">
          Hva vi lagrer
        </Heading>
        <Paragraph>
          Når du sender inn skjemaet, lagrer vi navn, e-postadresse, grunn for
          timen hvis du oppgir det, og tidspunktet for timen.
        </Paragraph>

        <Heading level={2} data-size="md">
          Hvorfor vi lagrer det
        </Heading>
        <Paragraph>
          Opplysningene brukes bare til å administrere timen og til å vise
          bestillingen til rådgiveren og administratorer.
        </Paragraph>

        <Heading level={2} data-size="md">
          Hvem som kan se opplysningene
        </Heading>
        <ul>
          <li>Rådgiveren du har bestilt time hos.</li>
          <li>Administratorer for tjenesten.</li>
          <li>
            Ingen andre, med mindre du selv deler den personlige lenken din.
          </li>
        </ul>

        <Heading level={2} data-size="md">
          Hvor lenge vi lagrer det
        </Heading>
        <Paragraph>
          Opplysningene skal slettes 12 måneder etter at timen har vært. Sletting
          er ikke bygget i denne fasen av prototypen.
        </Paragraph>

        <Heading level={2} data-size="md">
          Den personlige lenken
        </Heading>
        <Paragraph>
          Lenken til timen inneholder et tilfeldig token. Vi lagrer bare en hash
          av tokenet, ikke selve lenken. Du bør likevel ikke dele lenken med
          andre.
        </Paragraph>

        <Paragraph>
          Har du spørsmål om personvern i prototypen, kan du{" "}
          <Link href="mailto:post.hamar.katedralskole@innlandetfylke.no">
            sende e-post til skolen
          </Link>
          .
        </Paragraph>
      </div>
    </>
  );
}
