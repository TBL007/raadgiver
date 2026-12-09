import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";

export const instant = false;

export const metadata: Metadata = {
  title: "Rådgivere",
};

export default function AdminAdvisorsPage() {
  return (
    <>
      <Heading level={1} data-size="xl">
        Rådgivere
      </Heading>
      <Paragraph>
        Her vil du kunne administrere rådgivere. Rådgivere deaktiveres, men
        slettes aldri. Siden er under utvikling.
      </Paragraph>
    </>
  );
}
