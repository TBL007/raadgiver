import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import { requireAdvisor } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Rådgiver",
};

export default async function AdvisorPage() {
  const session = await requireAdvisor();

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
