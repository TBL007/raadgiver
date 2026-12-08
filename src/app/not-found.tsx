import { Button, Heading, Paragraph } from "@digdir/designsystemet-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <section className="page-section">
      <div className="container stacked">
        <Heading level={1} data-size="xl">
          Fant ikke siden
        </Heading>
        <Paragraph data-size="lg">
          Siden du leter etter finnes ikke, eller den har flyttet seg.
        </Paragraph>
        <div>
          <Button asChild>
            <Link href="/">Gå til forsiden</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
