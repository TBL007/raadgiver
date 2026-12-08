import { Link as DesignLink } from "@digdir/designsystemet-react";
import Link from "next/link";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div>
          <p className="site-footer__title">Rådgivertime</p>
          <p className="site-footer__text">
            Et studentprosjekt inspirert av Innlandet fylkes innbyggerløsninger.
            Tjenesten er ikke en offisiell tjeneste fra Innlandet fylke.
          </p>
        </div>
        <nav aria-label="Bunntekst" className="site-footer__nav">
          <DesignLink asChild>
            <Link href="/personvern">Personvern</Link>
          </DesignLink>
          <DesignLink asChild>
            <Link href="/tilgjengelighet">Tilgjengelighet</Link>
          </DesignLink>
          <DesignLink asChild>
            <Link href="/logg-inn">For rådgivere</Link>
          </DesignLink>
        </nav>
      </div>
    </footer>
  );
}
