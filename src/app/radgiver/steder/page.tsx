import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";

export const instant = false;

export const metadata: Metadata = {
  title: "Steder",
};

export default function AdvisorLocationsPage() {
  return (
    <>
      <Heading level={1} data-size="xl">
        Steder
      </Heading>
      <Paragraph>
        Her vil du kunne knytte reglene dine til et sted. Siden er under
        utvikling.
      </Paragraph>
    </>
  );
}
