import Link from "next/link";
import { Suspense } from "react";
import { AuthNav } from "@/components/AuthNav";
import { SiteHeader } from "@/components/SiteHeader";

export function Header() {
  return (
    <SiteHeader
      authSlot={
        <Suspense fallback={<Link href="/logg-inn">Logg inn</Link>}>
          <AuthNav />
        </Suspense>
      }
    />
  );
}
