import { Button, Heading, Paragraph, Textfield } from "@digdir/designsystemet-react";
import { ArrowUpRight, Search } from "iconoir-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { z } from "zod";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { getActiveResources, getResourceTopics } from "@/lib/resourceService";
import { filterResources } from "@/lib/resources";

export const instant = false;

export const metadata: Metadata = {
  title: "Ressurser og nyttige lenker",
  description:
    "Lenker til pålitelige kilder om studievalg, karriere, praksis, økonomi og trivsel for elever i videregående skole.",
};

const searchSchema = z.object({
  q: z.string().trim().max(120).optional(),
  tema: z.string().trim().max(80).optional(),
});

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

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function topicHref(topic: string, q: string): string {
  const params = new URLSearchParams();

  if (q) {
    params.set("q", q);
  }

  if (topic) {
    params.set("tema", topic);
  }

  const query = params.toString();

  return query ? `/ressurser?${query}` : "/ressurser";
}

type ResourcesPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ResourcesPage({
  searchParams,
}: ResourcesPageProps) {
  await connection();
  const raw = await searchParams;
  const parsed = searchSchema.safeParse({
    q: firstValue(raw.q),
    tema: firstValue(raw.tema),
  });
  const q = parsed.success ? (parsed.data.q ?? "") : "";
  const tema = parsed.success ? (parsed.data.tema ?? "") : "";

  const [topics, resources] = await Promise.all([
    getResourceTopics(),
    getActiveResources(),
  ]);
  const matches = filterResources(resources, { q, topic: tema });
  const hasFilter = Boolean(q || tema);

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
          <form className="resource-search" action="/ressurser" method="get">
            <div className="resource-search__row">
              <div className="resource-search__field">
                <Textfield
                  label="Søk i ressursene"
                  name="q"
                  type="search"
                  defaultValue={q}
                  placeholder="For eksempel lærling, stipend eller CV"
                />
              </div>
              <Button type="submit">
                <Search width={18} height={18} aria-hidden="true" />
                Søk
              </Button>
            </div>

            <ul className="topic-chips" aria-label="Filtrer på tema">
              <li>
                <Link
                  className="topic-chip"
                  href={topicHref("", q)}
                  aria-current={tema ? undefined : "true"}
                >
                  Alle
                </Link>
              </li>
              {topics.map((topic) => (
                <li key={topic.slug}>
                  <Link
                    className="topic-chip"
                    href={topicHref(topic.slug, q)}
                    aria-current={tema === topic.slug ? "true" : undefined}
                  >
                    {topic.name}
                  </Link>
                </li>
              ))}
            </ul>
          </form>

          <div className="resource-toolbar">
            <p className="result-count" role="status">
              {matches.length} {matches.length === 1 ? "ressurs" : "ressurser"}
            </p>
            {hasFilter ? (
              <Link className="filter-reset" href="/ressurser">
                Nullstill filter
              </Link>
            ) : null}
          </div>

          {matches.length === 0 ? (
            <div className="notice" role="status">
              <p className="notice__title">
                Fant ingen ressurser. Prøv et annet søk.
              </p>
            </div>
          ) : (
            <div className="resource-grid">
              {matches.map((resource) => (
                <article className="resource-card" key={resource.id}>
                  <span className="resource-card__topic">
                    {resource.topicName}
                  </span>
                  <Heading level={2} data-size="xs">
                    {resource.title}
                  </Heading>
                  <Paragraph>{resource.description}</Paragraph>
                  <a
                    className="resource-card__link"
                    href={resource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Åpne hos {resource.provider} (åpnes i ny fane)
                    <ArrowUpRight width={16} height={16} aria-hidden="true" />
                  </a>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
