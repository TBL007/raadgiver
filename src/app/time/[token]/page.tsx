import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BookingActions } from "@/components/BookingActions";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { getBookingByToken } from "@/lib/bookingService";
import { manageTokenSchema } from "@/lib/bookingValidation";
import { formatLongDate, formatTime } from "@/lib/time";

export const instant = false;

export const metadata: Metadata = {
  title: "Timen din",
  robots: { index: false, follow: false },
};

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
  const parsed = manageTokenSchema.safeParse(rawParams.token);

  if (!parsed.success) {
    notFound();
  }

  const booking = await getBookingByToken(parsed.data);

  if (!booking) {
    notFound();
  }

  return (
    <>
      <Breadcrumbs items={[{ label: "Timen din" }]} />

      <div className="narrow-page manage-page">
        <Heading level={1} data-size="xl">
          Din time hos {booking.advisorName}
        </Heading>

        <div className="details-box">
          <dl className="booking-summary">
            <div>
              <dt>Tid</dt>
              <dd>
                {formatLongDate(booking.startAt)} kl.{" "}
                {formatTime(booking.startAt)}–{formatTime(booking.endAt)}
              </dd>
            </div>
            <div>
              <dt>Lengde</dt>
              <dd>{booking.durationMinutes} minutter</dd>
            </div>
            <div>
              <dt>Rådgiver</dt>
              <dd>
                {booking.advisorName}
                <br />
                <span className="muted">{booking.advisorTitle}</span>
              </dd>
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
          </dl>
        </div>

        <BookingActions
          token={parsed.data}
          initialState={booking.state}
          cancelDeadlineHours={booking.cancelDeadlineHours}
          showNewConfirmation={rawSearchParams.ny === "1"}
        />

        <Paragraph data-size="sm">
          Lenken er personlig. Del den ikke med andre. Trenger du hjelp, kan du
          kontakte skolen på telefon.
        </Paragraph>
      </div>
    </>
  );
}
