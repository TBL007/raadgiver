import { Button } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppSidebar } from "@/components/AppSidebar";
import { signOutAction } from "@/lib/actions";
import { requireAdvisor } from "@/lib/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const items = [
  { label: "Mine timer", href: "/radgiver" },
  { label: "Tilgjengelighet", href: "/radgiver/tilgjengelighet" },
  { label: "Kategorier", href: "/radgiver/kategorier" },
  { label: "Steder", href: "/radgiver/steder" },
];

export default async function AdvisorLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireAdvisor();

  return (
    <div className="advisor-area">
      <header className="advisor-topbar">
        <div className="advisor-topbar__inner">
          <p className="advisor-topbar__eyebrow">Rådgiver</p>
          <p className="advisor-topbar__user">
            Innlogget som <strong>{session.user.name}</strong>
          </p>
        </div>
      </header>

      <div className="app-shell">
        <AppSidebar
          heading="Mine sider"
          items={items}
          footer={
            <form action={signOutAction}>
              <Button type="submit" variant="secondary" data-size="sm">
                Logg ut
              </Button>
            </form>
          }
        />
        <div className="app-main">{children}</div>
      </div>
    </div>
  );
}
