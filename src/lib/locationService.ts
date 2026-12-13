import "server-only";
import { asc, eq } from "drizzle-orm";
import { location } from "@/db/schema";
import { db } from "@/lib/db";

export type LocationRecord = {
  id: number;
  name: string;
  address: string;
  onlineUrl: string | null;
  active: boolean;
};

const locationColumns = {
  id: location.id,
  name: location.name,
  address: location.address,
  onlineUrl: location.onlineUrl,
  active: location.active,
} as const;

/** All locations, including inactive ones, for the advisor's own lists. */
export async function listLocations(): Promise<LocationRecord[]> {
  return db.select(locationColumns).from(location).orderBy(asc(location.name));
}

/** Locations that may be chosen for new availability or bookings. */
export async function listActiveLocations(): Promise<LocationRecord[]> {
  return db
    .select(locationColumns)
    .from(location)
    .where(eq(location.active, true))
    .orderBy(asc(location.name));
}
