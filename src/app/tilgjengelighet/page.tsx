import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tilgjengelighet",
};

export default function AccessibilityPage() {
  return (
    <section className="page-section">
      <div className="container stacked">
        <Heading level={1} data-size="xl">
          Tilgjengelighet
        </Heading>
        <Paragraph>
          Tjenesten skal følge kravene i WCAG 2.2 på nivå AA. Det betyr blant
          annet tastaturnavigasjon, synlig fokus, god kontrast og ledetekster på
          alle skjemafelt.
        </Paragraph>
        <Paragraph>
          Vi bruker Designsystemet fra Digitaliseringsdirektoratet for å sikre
          et tilgjengelig og gjenkjennelig grensesnitt.
        </Paragraph>
        <Paragraph>
          Den fullstendige tilgjengelighetserklæringen publiseres før tjenesten
          tas i bruk.
        </Paragraph>
      </div>
    </section>
  );
}
