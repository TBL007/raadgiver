import type { Metadata } from "next";
import { AuditLogList } from "@/components/AuditLogList";
import { listAuditLog } from "@/lib/adminOverviewService";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Logg",
};

export default async function AdminLogPage() {
  await requireRole("admin");
  const entries = await listAuditLog();

  return <AuditLogList initialEntries={entries} />;
}
