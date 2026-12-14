import type { Metadata } from "next";
import { AdvisorLocations } from "@/components/AdvisorLocations";
import { listLocationsWithUsage } from "@/lib/locationService";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Steder",
};

export default async function AdminLocationsPage() {
  await requireRole("admin");
  const locations = await listLocationsWithUsage();

  return <AdvisorLocations initialLocations={locations} />;
}
