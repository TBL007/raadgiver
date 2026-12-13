import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getAllBookings, bookingStatusLabel } from "@/lib/bookingService";
import { formatDateTime, formatTime } from "@/lib/time";

export const instant = false;

export const metadata: Metadata = {
  title: "Alle timer",
};

export default async function AdminBookingsPage() {
  await connection();
  const bookings = await getAllBookings();

  return (
    <>
      <Heading level={1} data-size="xl">
        Alle timer
      </Heading>
      <Paragraph>
        Alle bestillinger, med tidspunkt, rådgiver, kategori, elev og status.
        Listen er lesbar, men ikke redigerbar i denne fasen.
      </Paragraph>

      {bookings.length === 0 ? (
        <div className="notice">
          <p className="notice__title">Ingen bestillinger ennå</p>
          <p>Når elever bestiller timer, dukker de opp her.</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table>
            <caption className="visually-hidden">
              Alle bestillinger, sortert med nyeste først
            </caption>
            <thead>
              <tr>
                <th scope="col">Dato</th>
                <th scope="col">Tid</th>
                <th scope="col">Rådgiver</th>
                <th scope="col">Kategori</th>
                <th scope="col">Elev</th>
                <th scope="col">E-post</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id}>
                  <td>{formatDateTime(booking.startAt).split(" kl. ")[0]}</td>
                  <td>{formatTime(booking.startAt)}</td>
                  <td>{booking.advisorName}</td>
                  <td>{booking.categoryName ?? "Ikke angitt"}</td>
                  <td>{booking.studentName}</td>
                  <td>{booking.studentEmail}</td>
                  <td>
                    <span className="status-badge">
                      {bookingStatusLabel(booking.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
