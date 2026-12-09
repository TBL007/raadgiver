import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppSidebar } from "@/components/AppSidebar";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const items = [
  { label: "Oversikt", href: "/radgiver" },
  { label: "Tilgjengelighet", href: "/radgiver/tilgjengelighet" },
  { label: "Kategorier", href: "/radgiver/kategorier" },
  { label: "Steder", href: "/radgiver/steder" },
];

export default async function AdvisorLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireRole("advisor");

  return (
    <div className="app-shell">
      <AppSidebar heading="Rådgiver" items={items} />
      <div className="app-main">{children}</div>
    </div>
  );
}
