import type { Metadata } from "next";
import { AdminBookings } from "@/components/AdminBookings";
import {
  listAdminBookings,
  toAdminBookingRecord,
} from "@/lib/adminBookingService";
import { defaultAdvisorBookingRange } from "@/lib/advisorBookingService";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Alle timer",
};

export default async function AdminBookingsPage() {
  await requireRole("admin");
  const range = defaultAdvisorBookingRange();
  const list = await listAdminBookings({
    from: range.from,
    to: range.to,
  });

  return (
    <AdminBookings
      initialBookings={list.bookings.map(toAdminBookingRecord)}
      initialHasMore={list.hasMore}
      from={range.from.toISOString()}
      to={range.to.toISOString()}
    />
  );
}
