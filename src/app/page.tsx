import { Heading, Paragraph } from "@digdir/designsystemet-react";
import {
  Calendar,
  Compass,
  Mail,
  MapPin,
  Page,
  Phone,
  Search,
  Suitcase,
} from "iconoir-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { BookingForm } from "@/components/BookingForm";
import { getPublicAdvisors } from "@/lib/advisorService";
import { manageTokenSchema } from "@/lib/bookingValidation";
import { contact } from "@/lib/site";

export const instant = false;

export const metadata: Metadata = {
  title: "Utdannings- og yrkesrådgiver",
};

const steps = [
  { title: "Velg rådgiver og tid" },
  { title: "Fortell kort hva du trenger hjelp til" },
  { title: "Få bekreftelse på e-post. Du kan endre eller avbestille." },
];

const helpCards = [
  {
    icon: Compass,
    text: "Veiledning i valg av yrke og utdanning, også i utlandet.",
  },
  {
    icon: Search,
    text: "Opplæring i å finne informasjon og bruke veiledningsverktøy.",
  },
  {
    icon: Calendar,
    text: "Informasjon om frister, krav og finansiering.",
  },
  {
    icon: Suitcase,
    text: "Informasjon om yrker og arbeidsmarked.",
  },
  {
    icon: Page,
    text: "Veiledning i å søke jobb.",
  },
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function parseAdvisorId(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = Number(raw);

  return Number.isInteger(id) && id > 0 ? id : null;
}

function parseChangeToken(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = manageTokenSchema.safeParse(raw);

  return parsed.success ? parsed.data : null;
}

type HomeProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Home({ searchParams }: HomeProps) {
  await connection();
  const [advisors, rawSearchParams] = await Promise.all([
    getPublicAdvisors(),
    searchParams,
  ]);
  const initialAdvisorId = parseAdvisorId(rawSearchParams.radgiver);
  const initialChangeToken = parseChangeToken(rawSearchParams.erstatter);

  return (
    <>
      <section className="hero">
        <div className="container">
          <div className="hero__panel cut-corner">
            <div className="hero__content">
              <Heading level={1} data-size="xl">
                Utdannings- og yrkesrådgiver
              </Heading>
              <Paragraph className="hero__lead">
                Vi hjelper deg med å ta gode valg.
              </Paragraph>
              <div className="hero__actions">
                <Link className="hero__primary" href="#bestill">
                  Bestill time
                </Link>
                <Link className="hero__secondary" href="/ressurser">
                  Se ressurser
                </Link>
              </div>
              <p className="hero__note">
                Du kan også si fra i resepsjonen, telefon {contact.phone}.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="slik-far-du-veiledning">
        <div className="container">
          <div className="section__header">
            <Heading level={2} data-size="lg">
              Slik får du veiledning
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
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section section--tinted" id="hva-kan-vi-hjelpe-med">
        <div className="container">
          <div className="section__header">
            <Heading level={2} data-size="lg">
              Hva kan vi hjelpe deg med?
            </Heading>
            <Paragraph>
              La oss hjelpe deg med å planlegge din egen karriere.
            </Paragraph>
          </div>

          <div className="help-grid">
            {helpCards.map((card) => {
              const Icon = card.icon;

              return (
                <article className="help-card" key={card.text}>
                  <span className="help-card__icon" aria-hidden="true">
                    <Icon width={24} height={24} />
                  </span>
                  <Paragraph>{card.text}</Paragraph>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <div className="callout callout--muted cut-corner">
            <div>
              <Heading level={2} data-size="md">
                Trenger du noen å snakke med?
              </Heading>
              <Paragraph>
                Problemene kan være knyttet til venner, familie eller
                klassekamerater. En sosialpedagogisk rådgiver hjelper deg. Vi kan
                også ta kontakt med andre som kan hjelpe utenfor skolen.
              </Paragraph>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="radgivere">
        <div className="container">
          <div className="section__header">
            <Heading level={2} data-size="lg">
              Rådgivere
            </Heading>
            <Paragraph>
              Finn den rådgiveren som har ansvar for din klasse.
            </Paragraph>
          </div>

          {advisors.length === 0 ? (
            <div className="notice">
              <p className="notice__title">Ingen rådgivere er publisert nå</p>
              <p>
                Ta kontakt med skolen på telefon {contact.phone}, så hjelper vi
                deg videre.
              </p>
            </div>
          ) : (
            <div className="advisor-grid">
              {advisors.map((advisor) => (
                <article className="advisor-card" key={advisor.id}>
                  <div className="advisor-card__media">
                    {advisor.photoUrl ? (
                      <Image
                        src={advisor.photoUrl}
                        alt={advisor.name}
                        width={400}
                        height={300}
                        className="advisor-card__photo"
                        unoptimized
                      />
                    ) : (
                      <div
                        className="advisor-photo-placeholder"
                        aria-hidden="true"
                      >
                        {initials(advisor.name)}
                      </div>
                    )}
                  </div>
                  <div className="advisor-card__body">
                    <Heading level={3} data-size="sm">
                      {advisor.name}
                    </Heading>
                    <p className="advisor-card__title">{advisor.title}</p>
                    {advisor.description ? (
                      <p className="advisor-card__description">
                        {advisor.description}
                      </p>
                    ) : null}
                    <div className="advisor-card__contact">
                      {advisor.phone ? (
                        <a href={`tel:${advisor.phone.replaceAll(" ", "")}`}>
                          <Phone width={16} height={16} aria-hidden="true" />
                          {advisor.phone}
                        </a>
                      ) : null}
                      {advisor.publicEmail ? (
                        <a href={`mailto:${advisor.publicEmail}`}>
                          <Mail width={16} height={16} aria-hidden="true" />
                          {advisor.publicEmail}
                        </a>
                      ) : null}
                    </div>
                    <div className="advisor-card__action">
                      <Link
                        className="text-link"
                        href={`/?radgiver=${advisor.id}#bestill`}
                      >
                        Bestill time
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section section--tinted" id="bestill">
        <div className="container">
          <div className="section__header">
            <Heading level={2} data-size="lg">
              Bestill time
            </Heading>
            <Paragraph>
              Velg rådgiver, kategori og en ledig tid. Bekreftelsen kommer på
              e-post.
            </Paragraph>
          </div>

          <div className="booking-card">
            <BookingForm
              advisors={advisors}
              initialAdvisorId={initialAdvisorId}
              initialChangeToken={initialChangeToken}
            />
          </div>
        </div>
      </section>

      <section className="section" id="kontakt">
        <div className="container">
          <div className="section__header">
            <Heading level={2} data-size="lg">
              Kontakt oss
            </Heading>
            <Paragraph>
              Du kan også si fra i resepsjonen.
            </Paragraph>
          </div>

          <ul className="contact-list">
            <li className="contact-list__item">
              <span className="contact-list__icon" aria-hidden="true">
                <Phone width={20} height={20} />
              </span>
              <span>
                <span className="contact-list__label">Telefon</span>
                <a className="contact-list__value" href={contact.phoneHref}>
                  {contact.phone}
                </a>
              </span>
            </li>
            <li className="contact-list__item">
              <span className="contact-list__icon" aria-hidden="true">
                <Mail width={20} height={20} />
              </span>
              <span>
                <span className="contact-list__label">E-post</span>
                <a
                  className="contact-list__value"
                  href={`mailto:${contact.email}`}
                >
                  {contact.email}
                </a>
              </span>
            </li>
            <li className="contact-list__item">
              <span className="contact-list__icon" aria-hidden="true">
                <MapPin width={20} height={20} />
              </span>
              <span>
                <span className="contact-list__label">Besøksadresse</span>
                <a
                  className="contact-list__value"
                  href={contact.addressHref}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {contact.address}
                </a>
              </span>
            </li>
          </ul>
        </div>
      </section>
    </>
  );
}
