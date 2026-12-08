"use client";
import { Button, Heading, Paragraph } from "@digdir/designsystemet-react";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="page-section">
      <div className="container stacked">
        <Heading level={1} data-size="xl">
          Noe gikk galt
        </Heading>
        <Paragraph data-size="lg">
          Vi fikk en uventet feil. Prøv igjen om et øyeblikk.
        </Paragraph>
        <div>
          <Button onClick={() => reset()}>Prøv igjen</Button>
        </div>
      </div>
    </section>
  );
}
