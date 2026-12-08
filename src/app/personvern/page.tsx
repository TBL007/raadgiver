import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Personvern",
};

export default function PrivacyPage() {
  return (
    <section className="page-section">
      <div className="container stacked">
        <Heading level={1} data-size="xl">
          Personvern
        </Heading>
        <Paragraph>
          Når du bestiller en time, lagrer vi navn, e-postadresse, telefonnummer
          hvis du oppgir det, og opplysninger om timen. Opplysningene brukes
          bare til å administrere bookingen og sende deg bekreftelser og
          påminnelser.
        </Paragraph>
        <Paragraph>
          Den personlige lenken til timen inneholder et tilfeldig token. Vi
          lagrer bare en hash av tokenet, ikke selve lenken.
        </Paragraph>
        <Paragraph>
          Den fullstendige personvernerklæringen publiseres før tjenesten tas i
          bruk.
        </Paragraph>
      </div>
    </section>
  );
}
