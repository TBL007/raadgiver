import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ResourceBrowser } from "@/components/ResourceBrowser";
import { getActiveResources, getResourceTopics } from "@/lib/resourceService";

export const instant = false;

export const metadata: Metadata = {
  title: "Ressurser og nyttige lenker",
  description:
    "Lenker til pålitelige kilder om studievalg, karriere, praksis, økonomi og trivsel for elever i videregående skole.",
};

const steps = [
  {
    title: "Utforsk yrker og utdanninger",
    text: "Bruk utdanning.no og vilbli.no til å sammenligne yrker, programområder og krav.",
  },
  {
    title: "Sjekk frister, krav og finansiering",
    text: "Finn søknadsfrister, opptakskrav og hva du kan få i stipend og lån.",
  },
  {
    title: "Snakk med en rådgiver",
    text: "Ta med spørsmålene dine til en samtale, så hjelper vi deg videre.",
    href: "/#bestill",
    linkLabel: "Bestill time",
  },
  {
    title: "Søk og følg opp",
    text: "Send søknaden i tide, og følg med på svar og eventuelle suppleringer.",
  },
];

export default async function ResourcesPage() {
  await connection();
  // All active resources and topics are loaded once. Search and filtering
  // happen in the browser, so the URL never changes for these controls.
  const [topics, resources] = await Promise.all([
    getResourceTopics(),
    getActiveResources(),
  ]);

  return (
    <>
      <Breadcrumbs items={[{ label: "Ressurser" }]} />

      <section className="page-header">
        <div className="container page-header__inner">
          <Heading level={1} data-size="xl">
            Ressurser og nyttige lenker
          </Heading>
          <Paragraph>
            Her finner du pålitelige kilder om studievalg, karriere, økonomi og
            jobbsøking. Alle lenkene går til offisielle tjenester.
          </Paragraph>
        </div>
      </section>

      <section className="page-section">
        <div className="container">
          <div className="section__header">
            <Heading level={2} data-size="lg">
              Slik tar du gode valg
            </Heading>
          </div>

          <ol className="steps">
            {steps.map((step, index) => (
              <li className="step-card" key={step.title}>
                <span className="step-card__number" aria-hidden="true">
                  {index + 1}
                </span>
                <Heading level={3} data-size="sm">
                  {step.title}
                </Heading>
                <Paragraph>{step.text}</Paragraph>
                {step.href ? (
                  <Link className="text-link step-card__link" href={step.href}>
                    {step.linkLabel}
                  </Link>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="page-section" id="ressurser">
        <div className="container">
          <ResourceBrowser topics={topics} resources={resources} />
        </div>
      </section>
    </>
  );
}
