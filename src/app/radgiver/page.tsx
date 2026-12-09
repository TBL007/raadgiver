import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Rådgiver",
};

export default async function AdvisorPage() {
  const session = await requireRole("advisor");

  return (
    <>
      <Heading level={1} data-size="xl">
        Hei, {session.user.name}
      </Heading>
      <Paragraph data-size="lg">
        Her får du oversikt over dine egne timer.
      </Paragraph>
      <Paragraph>
        Oversikt over bookinger, tilgjengelighet, kategorier og steder kommer i
        en senere fase. Denne prototypen viser bare strukturen.
      </Paragraph>
    </>
  );
}
