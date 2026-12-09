import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";

export const instant = false;

export const metadata: Metadata = {
  title: "Tilgjengelighet",
};

export default function AdvisorAvailabilityPage() {
  return (
    <>
      <Heading level={1} data-size="xl">
        Tilgjengelighet
      </Heading>
      <Paragraph>
        Her vil du kunne legge inn ukentlige regler og unntak for når du er
        ledig. Siden er under utvikling.
      </Paragraph>
    </>
  );
}
