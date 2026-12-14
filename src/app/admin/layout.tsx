import { Button } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppSidebar } from "@/components/AppSidebar";
import { signOutAction } from "@/lib/actions";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const items = [
  { label: "Oversikt", href: "/admin" },
  { label: "Timer", href: "/admin/timer" },
  { label: "Rådgivere", href: "/admin/radgivere" },
  { label: "Kategorier", href: "/admin/kategorier" },
  { label: "Steder", href: "/admin/steder" },
  { label: "Ressurser", href: "/admin/ressurser" },
  { label: "Innhold", href: "/admin/innhold" },
  { label: "Logg", href: "/admin/logg" },
];

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireRole("admin");

  return (
    <div className="advisor-area">
      <header className="advisor-topbar">
        <div className="advisor-topbar__inner">
          <p className="advisor-topbar__eyebrow">Administrasjon</p>
          <p className="advisor-topbar__user">
            Innlogget som <strong>{session.user.name}</strong>
          </p>
        </div>
      </header>

      <div className="app-shell">
        <AppSidebar
          heading="Administrasjon"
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
