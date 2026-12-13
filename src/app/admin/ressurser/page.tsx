import type { Metadata } from "next";
import { ResourceAdmin } from "@/components/ResourceAdmin";
import { listAdminResourceData } from "@/lib/adminResourceService";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Ressurser",
};

export default async function AdminResourcesPage() {
  await requireRole("admin");
  const data = await listAdminResourceData();

  return <ResourceAdmin initialData={data} />;
}
