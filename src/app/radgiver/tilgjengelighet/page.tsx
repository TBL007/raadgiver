import type { Metadata } from "next";
import { AvailabilityEditor } from "@/components/AvailabilityEditor";
import { getAvailabilityPreview, listAvailabilityExceptions, listAvailabilityRules } from "@/lib/advisorAvailabilityService";
import { addDays } from "@/lib/availability";
import { listActiveLocations } from "@/lib/locationService";
import { requireAdvisor } from "@/lib/session";
import { toOsloDateString } from "@/lib/time";

export const instant = false;

export const metadata: Metadata = {
  title: "Tilgjengelighet",
};

export default async function AdvisorAvailabilityPage() {
  const session = await requireAdvisor();
  const today = toOsloDateString(new Date());

  const [rules, exceptions, locations, preview] = await Promise.all([
    listAvailabilityRules(session.advisor.id),
    listAvailabilityExceptions(session.advisor.id),
    listActiveLocations(),
    getAvailabilityPreview({
      advisorId: session.advisor.id,
      from: today,
      to: addDays(today, 13),
    }),
  ]);

  return (
    <AvailabilityEditor
      initialRules={rules}
      initialExceptions={exceptions}
      initialPreview={preview}
      locations={locations}
      today={today}
    />
  );
}
