import {
  Alert,
  Button,
  Heading,
  Link as DesignLink,
  Paragraph,
} from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Bestill tid hos en rådgiver",
};

const steps = [
  {
    title: "Finn en ledig tid",
    text: "Velg rådgiver, kategori og sted, og se hvilke timer som er ledige. Du trenger ikke å logge inn.",
  },
  {
    title: "Bekreft med e-post",
    text: "Fyll inn navn og e-postadresse. Du får en bekreftelse med en personlig lenke til timen.",
  },
  {
    title: "Endre eller avbestille",
    text: "Bruk lenken i bekreftelsen for å flytte eller avbestille timen innen fristen.",
  },
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="container hero__content">
          <Heading level={1} data-size="xl">
            Book tid hos en rådgiver
          </Heading>
          <Paragraph data-size="lg">
            Få hjelp med studievalg, karriere og praksis. Bestill en samtale som
            passer deg, uten å logge inn.
          </Paragraph>
          <div className="hero__actions">
            <Button asChild>
              <Link href="#slik-fungerer-det">Slik fungerer det</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/logg-inn">For rådgivere</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="section" id="slik-fungerer-det">
        <div className="container">
          <Heading level={2} data-size="lg" className="section__heading">
            Slik fungerer det
          </Heading>
          <div className="card-grid">
            {steps.map((step, index) => (
              <div className="info-card" key={step.title}>
                <span className="info-card__step" aria-hidden="true">
                  {index + 1}
                </span>
                <Heading level={3} data-size="sm">
                  {step.title}
                </Heading>
                <Paragraph>{step.text}</Paragraph>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--tinted">
        <div className="container stacked">
          <Heading level={2} data-size="lg">
            For rådgivere og administratorer
          </Heading>
          <Paragraph>
            Rådgivere administrerer egne timer, tilgjengelighet, kategorier og
            steder. Administratorer ser alle timer og kan deaktivere
            rådgivere.
          </Paragraph>
          <div>
            <DesignLink asChild>
              <Link href="/logg-inn">Logg inn med e-post</Link>
            </DesignLink>
          </div>
          <Alert data-color="info">
            Dette er et studentprosjekt inspirert av Innlandet fylke. Tjenesten
            er ikke en offisiell tjeneste fra fylkeskommunen.
          </Alert>
        </div>
      </section>
    </>
  );
}
