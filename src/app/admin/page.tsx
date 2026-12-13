import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getAdminOverviewCounters } from "@/lib/adminOverviewService";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Administrasjon",
};

export default async function AdminPage() {
  const session = await requireRole("admin");
  const counters = await getAdminOverviewCounters();

  const cards = [
    {
      label: "Kommende timer",
      value: counters.upcomingBookings,
      href: "/admin/timer",
      note: "Bookede timer som ikke har startet",
    },
    {
      label: "Forespørsler siste 7 dager",
      value: counters.requestsLastWeek,
      href: "/admin/timer",
      note: "Alle nye bestillinger i perioden",
    },
    {
      label: "Aktive rådgivere",
      value: counters.activeAdvisors,
      href: "/admin/radgivere",
      note: "Rådgivere som kan ta imot timer",
    },
    {
      label: "E-poster som har feilet",
      value: counters.failedEmails,
      href: "/admin/logg",
      note: "Etter fem forsøk i køen",
    },
  ];

  return (
    <>
      <Heading level={1} data-size="xl">
        Hei, {session.user.name}
      </Heading>
      <Paragraph data-size="lg">
        Oversikt over timer, rådgivere og e-postkøen.
      </Paragraph>

      <div className="admin-counters">
        {cards.map((card) => (
          <Link className="admin-counter" href={card.href} key={card.label}>
            <span className="admin-counter__value">{card.value}</span>
            <span className="admin-counter__label">{card.label}</span>
            <span className="admin-counter__note">{card.note}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
