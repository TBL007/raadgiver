import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";

export const instant = false;

export const metadata: Metadata = {
  title: "Kategorier",
};

export default function AdvisorCategoriesPage() {
  return (
    <>
      <Heading level={1} data-size="xl">
        Kategorier
      </Heading>
      <Paragraph>
        Her vil du kunne velge hvilke kategorier du tar imot timer for. Siden er
        under utvikling.
      </Paragraph>
    </>
  );
}
