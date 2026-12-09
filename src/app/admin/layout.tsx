import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppSidebar } from "@/components/AppSidebar";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const items = [
  { label: "Oversikt", href: "/admin" },
  { label: "Alle timer", href: "/admin/timer" },
  { label: "Rådgivere", href: "/admin/radgivere" },
];

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireRole("admin");

  return (
    <div className="app-shell">
      <AppSidebar heading="Administrasjon" items={items} />
      <div className="app-main">{children}</div>
    </div>
  );
}
