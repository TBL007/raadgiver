import "server-only";
import { and, asc, eq, or } from "drizzle-orm";
import { availabilityException, availabilityRule, location } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { isDuplicateKeyError } from "@/lib/dbErrors";

export type LocationRecord = {
  id: number;
  name: string;
  address: string;
  onlineUrl: string | null;
  active: boolean;
  /** How many active rules, exceptions and future bookings use this place. */
  usageCount?: number;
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

/**
 * Every location with how many active rules and exceptions use it, for the
 * admin list. The same count guards deactivation.
 */
export async function listLocationsWithUsage(): Promise<LocationRecord[]> {
  const [rows, ruleRows, exceptionRows] = await Promise.all([
    listLocations(),
    db
      .select({ locationId: availabilityRule.locationId })
      .from(availabilityRule)
      .where(eq(availabilityRule.active, true)),
    db
      .select({ locationId: availabilityException.locationId })
      .from(availabilityException)
      .where(
        or(
          eq(availabilityException.type, "extra"),
          eq(availabilityException.type, "locationOverride"),
        ),
      ),
  ]);

  const usage = new Map<number, number>();

  for (const row of [...ruleRows, ...exceptionRows]) {
    if (row.locationId !== null) {
      usage.set(row.locationId, (usage.get(row.locationId) ?? 0) + 1);
    }
  }

  return rows.map((row) => ({
    ...row,
    usageCount: usage.get(row.id) ?? 0,
  }));
}

/** Locations that may be chosen for new availability or bookings. */
export async function listActiveLocations(): Promise<LocationRecord[]> {
  return db
    .select(locationColumns)
    .from(location)
    .where(eq(location.active, true))
    .orderBy(asc(location.name));
}

export type LocationErrorCode = "notFound" | "duplicate" | "inUse";

export class LocationError extends Error {
  code: LocationErrorCode;
  usageCount?: number;

  constructor(code: LocationErrorCode, message: string, usageCount?: number) {
    super(message);
    this.name = "LocationError";
    this.code = code;
    this.usageCount = usageCount;
  }
}

export type LocationWriteInput = {
  name: string;
  address: string;
  onlineUrl: string | null;
};

type Reader = Pick<typeof db, "select">;

/**
 * Counts the active rules and exceptions that use the location. Future
 * bookings are not counted because they follow from those rules and
 * exceptions, and a location with bookings but no rule is still in use.
 */
async function countActiveUsage(reader: Reader, id: number): Promise<number> {
  const [ruleRows, exceptionRows] = await Promise.all([
    reader
      .select({ id: availabilityRule.id })
      .from(availabilityRule)
      .where(
        and(eq(availabilityRule.locationId, id), eq(availabilityRule.active, true)),
      ),
    reader
      .select({ id: availabilityException.id })
      .from(availabilityException)
      .where(
        and(
          eq(availabilityException.locationId, id),
          or(
            eq(availabilityException.type, "extra"),
            eq(availabilityException.type, "locationOverride"),
          ),
        ),
      ),
  ]);

  return ruleRows.length + exceptionRows.length;
}

/** Creates a location shared by every advisor. */
export async function createLocation(options: {
  actorUserId: string;
  input: LocationWriteInput;
}): Promise<LocationRecord> {
  try {
    return await db.transaction(async (tx) => {
      const [header] = await tx
        .insert(location)
        .values({
          name: options.input.name,
          address: options.input.address,
          onlineUrl: options.input.onlineUrl,
        })
        .$returningId();

      const id = header?.id;

      if (!id) {
        throw new LocationError("notFound", "The location was not created.");
      }

      await writeAuditLog(
        {
          actorUserId: options.actorUserId,
          action: "location.created",
          entityType: "location",
          entityId: id,
          metadata: { name: options.input.name },
        },
        tx,
      );

      return {
        id,
        name: options.input.name,
        address: options.input.address,
        onlineUrl: options.input.onlineUrl,
        active: true,
        usageCount: 0,
      };
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new LocationError(
        "duplicate",
        "A location with this name already exists.",
      );
    }

    throw error;
  }
}

export type LocationUpdateInput = LocationWriteInput & { active: boolean };

/**
 * Edits a location. Deactivating one that is still used by an active rule or
 * exception is refused, so existing availability never points at a hidden
 * place. The caller runs the booking location sync afterwards.
 */
export async function updateLocation(options: {
  actorUserId: string;
  id: number;
  input: LocationUpdateInput;
}): Promise<LocationRecord> {
  try {
    return await db.transaction(async (tx) => {
      const rows = await tx
        .select({
          id: location.id,
          active: location.active,
        })
        .from(location)
        .where(eq(location.id, options.id))
        .for("update")
        .limit(1);

      const existing = rows[0];

      if (!existing) {
        throw new LocationError("notFound", "The location was not found.");
      }

      if (existing.active && !options.input.active) {
        const usageCount = await countActiveUsage(tx, options.id);

        if (usageCount > 0) {
          throw new LocationError(
            "inUse",
            "The location is used by active availability.",
            usageCount,
          );
        }
      }

      await tx
        .update(location)
        .set({
          name: options.input.name,
          address: options.input.address,
          onlineUrl: options.input.onlineUrl,
          active: options.input.active,
        })
        .where(eq(location.id, options.id));

      await writeAuditLog(
        {
          actorUserId: options.actorUserId,
          action: options.input.active
            ? "location.updated"
            : "location.deactivated",
          entityType: "location",
          entityId: options.id,
          metadata: { name: options.input.name },
        },
        tx,
      );

      return {
        id: options.id,
        name: options.input.name,
        address: options.input.address,
        onlineUrl: options.input.onlineUrl,
        active: options.input.active,
      };
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new LocationError(
        "duplicate",
        "A location with this name already exists.",
      );
    }

    throw error;
  }
}
