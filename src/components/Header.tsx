import { Link as DesignLink } from "@digdir/designsystemet-react";
import Link from "next/link";
import { Suspense } from "react";
import { AuthNav } from "@/components/AuthNav";

export function Header() {
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link href="/" className="site-brand">
          <span className="site-brand__mark" aria-hidden="true">
            R
          </span>
          <span className="site-brand__text">
            <span className="site-brand__name">Rådgivertime</span>
            <span className="site-brand__tagline">Rådgivning for studenter</span>
          </span>
        </Link>

        <nav aria-label="Hovedmeny" className="site-nav">
          <DesignLink asChild>
            <Link href="/">Bestill time</Link>
          </DesignLink>
          <DesignLink asChild>
            <Link href="/personvern">Personvern</Link>
          </DesignLink>
          <DesignLink asChild>
            <Link href="/tilgjengelighet">Tilgjengelighet</Link>
          </DesignLink>
          <Suspense
            fallback={
              <DesignLink asChild>
                <Link href="/logg-inn">Logg inn</Link>
              </DesignLink>
            }
          >
            <AuthNav />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}
