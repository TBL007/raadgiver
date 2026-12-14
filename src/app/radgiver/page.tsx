import type { Metadata } from "next";
import { AdvisorBookings } from "@/components/AdvisorBookings";
import { getAppBaseUrl } from "@/lib/appUrl";
import {
  defaultAdvisorBookingRange,
  getOrCreateFeedToken,
  listAdvisorBookings,
  toAdvisorBookingRecord,
} from "@/lib/advisorBookingService";
import { requireAdvisor } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Mine timer",
};

export default async function AdvisorPage() {
  const session = await requireAdvisor();
  const range = defaultAdvisorBookingRange();
  const [list, feedToken] = await Promise.all([
    listAdvisorBookings({
      advisorId: session.advisor.id,
      from: range.from,
      to: range.to,
    }),
    getOrCreateFeedToken(session.advisor.id),
  ]);

  const feedUrl = feedToken
    ? `${getAppBaseUrl()}/api/advisor/feed/${encodeURIComponent(feedToken)}/calendar.ics`
    : "";

  return (
    <AdvisorBookings
      initialBookings={list.bookings.map(toAdvisorBookingRecord)}
      initialHasMore={list.hasMore}
      from={range.from.toISOString()}
      to={range.to.toISOString()}
      initialFeedUrl={feedUrl}
    />
  );
}
