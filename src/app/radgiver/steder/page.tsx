import type { Metadata } from "next";
import { AdvisorLocations } from "@/components/AdvisorLocations";
import { listLocations } from "@/lib/locationService";
import { requireAdvisor } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Steder",
};

export default async function AdvisorLocationsPage() {
  await requireAdvisor();
  const locations = await listLocations();

  return <AdvisorLocations initialLocations={locations} />;
}
