import { Button, Heading, Paragraph } from "@digdir/designsystemet-react";
import { Calendar, CheckCircle } from "iconoir-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import {
  bookingStatusLabel,
  getBookingByManageToken,
} from "@/lib/bookingService";
import { formatLongDate, formatTime } from "@/lib/time";

export const instant = false;

export const metadata: Metadata = {
  title: "Timen din",
  robots: { index: false, follow: false },
};

const tokenSchema = z
  .string()
  .min(20)
  .max(120)
  .regex(/^[A-Za-z0-9_-]+$/);

type BookingPageProps = {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function BookingPage({
  params,
  searchParams,
}: BookingPageProps) {
  await connection();
  const [rawParams, rawSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  const parsed = tokenSchema.safeParse(rawParams.token);

  if (!parsed.success) {
    notFound();
  }

  const booking = await getBookingByManageToken(parsed.data);

  if (!booking) {
    notFound();
  }

  const isNew = rawSearchParams.ny === "1";

  return (
    <>
      <Breadcrumbs items={[{ label: "Timen din" }]} />

      <div className="narrow-page">
        {isNew ? (
          <div className="status-banner" role="status">
            <CheckCircle width={24} height={24} aria-hidden="true" />
            <p>Timen er bestilt. Du får en bekreftelse på e-post.</p>
          </div>
        ) : null}

        <Heading level={1} data-size="xl">
          Din time hos {booking.advisorName}
        </Heading>
        <Paragraph>
          Her ser du opplysningene om timen din. Lenken er personlig, og du bør
          ikke dele den med andre.
        </Paragraph>

        <div className="details-box">
          <dl className="booking-summary">
            <div>
              <dt>Tid</dt>
              <dd>
                {formatLongDate(booking.startAt)} kl.{" "}
                {formatTime(booking.startAt)}
              </dd>
            </div>
            <div>
              <dt>Rådgiver</dt>
              <dd>{booking.advisorName}</dd>
            </div>
            <div>
              <dt>Kategori</dt>
              <dd>{booking.categoryName ?? "Ikke angitt"}</dd>
            </div>
            <div>
              <dt>Sted</dt>
              <dd>
                {booking.locationName}
                <br />
                <span className="muted">{booking.locationAddress}</span>
              </dd>
            </div>
            <div>
              <dt>Grunn</dt>
              <dd>{booking.reason ?? "Ikke oppgitt"}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{bookingStatusLabel(booking.status)}</dd>
            </div>
          </dl>
        </div>

        <div className="button-row">
          <Button type="button" disabled>
            <Calendar width={18} height={18} aria-hidden="true" />
            Legg til i kalender
          </Button>
          <Button type="button" variant="secondary" disabled>
            Endre time
          </Button>
          <Button type="button" variant="secondary" disabled>
            Avbestill time
          </Button>
        </div>
        <Paragraph data-size="sm">
          Endring og avbestilling kommer i en senere fase. Trenger du å flytte
          timen nå, kontakt skolen på telefon.
        </Paragraph>
      </div>
    </>
  );
}
