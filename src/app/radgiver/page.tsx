import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Rådgiver",
  robots: { index: false, follow: false },
};

export default async function AdvisorPage() {
  const session = await requireRole("advisor");

  return (
    <section className="page-section">
      <div className="container stacked">
        <Heading level={1} data-size="xl">
          Hei, {session.user.name}
        </Heading>
        <Paragraph data-size="lg">
          Her vil du se og administrere dine egne timer. Siden er under
          utvikling.
        </Paragraph>
        <Paragraph>
          I neste fase kommer oversikt over bookinger, tilgjengelighet,
          kategorier og steder.
        </Paragraph>
      </div>
    </section>
  );
}
