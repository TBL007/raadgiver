import { Heading, Paragraph } from "@digdir/designsystemet-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Administrasjon",
};

export default async function AdminPage() {
  const session = await requireRole("admin");

  return (
    <>
      <Heading level={1} data-size="xl">
        Hei, {session.user.name}
      </Heading>
      <Paragraph data-size="lg">
        Her får du oversikt over alle timer og administrasjon av rådgivere.
      </Paragraph>
      <Paragraph>
        <Link className="text-link" href="/admin/timer">
          Se alle bestillinger
        </Link>
      </Paragraph>
    </>
  );
}
