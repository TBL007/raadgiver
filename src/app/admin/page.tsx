import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Administrasjon",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const session = await requireRole("admin");

  return (
    <section className="page-section">
      <div className="container stacked">
        <Heading level={1} data-size="xl">
          Administrasjon
        </Heading>
        <Paragraph data-size="lg">
          Hei, {session.user.name}. Her kommer oversikt over alle timer og
          administrasjon av rådgivere.
        </Paragraph>
        <Paragraph>Siden er under utvikling.</Paragraph>
      </div>
    </section>
  );
}
