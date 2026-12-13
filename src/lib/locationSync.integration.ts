import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { addDays } from "./availability";
import { getIsoWeekday, osloDateTimeToUtc, toOsloDateString } from "./time";

/**
 * Database tests for the location sync. They are opt-in because they need a
 * disposable MySQL/MariaDB schema:
 *
 *   TEST_DATABASE_URL=mysql://user:pass@host:3306/test_location npm run test:db
 *
 * The database name must start with "test".
 */

const databaseUrl = process.env.TEST_DATABASE_URL;
const MARKER = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

process.env.OUTBOX_AUTO_SEND = "false";

function databaseNameFromUrl(url: string): string | null {
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\/+/, ""));
  } catch {
    return null;
  }
}

const databaseName = databaseUrl ? databaseNameFromUrl(databaseUrl) : null;
const canRun = Boolean(
  databaseUrl && databaseName && /^test/i.test(databaseName),
);

type DbModule = typeof import("@/lib/db");
type SchemaModule = typeof import("@/db/schema");
type SyncModule = typeof import("./locationSync");
type LocationModule = typeof import("./locationService");

let db: DbModule["db"];
let pool: DbModule["pool"];
let schema: SchemaModule;
let sync: SyncModule;
let locations: LocationModule;

let advisorId: number;
let firstLocationId: number;
let secondLocationId: number;
let ruleId: number;
const bookingId = randomUUID();
const userId = `${MARKER}-advisor`;
const testDate = addDays(toOsloDateString(new Date()), 7);

const suite = canRun ? describe : describe.skip;

suite("location sync", () => {
  before(async () => {
    if (!canRun || !databaseUrl) {
      return;
    }

    process.env.DATABASE_URL = databaseUrl;

    db = (await import("@/lib/db")).db;
    pool = (await import("@/lib/db")).pool;
    schema = await import("@/db/schema");
    sync = await import("./locationSync");
    locations = await import("./locationService");

    await migrate(db, { migrationsFolder: "src/db/migrations" });

    await db.insert(schema.user).values({
      id: userId,
      name: `Test Rådgiver ${MARKER}`,
      email: `${MARKER}-advisor@test.invalid`,
      emailVerified: true,
      role: "advisor",
    });

    const advisorRows = await db
      .insert(schema.advisor)
      .values({ userId, title: "Testrådgiver", active: true })
      .$returningId();
    advisorId = advisorRows[0].id;

    const locationRows = await db
      .insert(schema.location)
      .values([
        { name: `Sted A ${MARKER}`, address: "Testveien 1", active: true },
        { name: `Sted B ${MARKER}`, address: "Testveien 2", active: true },
      ])
      .$returningId();
    firstLocationId = locationRows[0].id;
    secondLocationId = locationRows[1].id;

    const [firstLocation] = await db
      .select()
      .from(schema.location)
      .where(eq(schema.location.id, firstLocationId));

    const ruleRows = await db
      .insert(schema.availabilityRule)
      .values({
        advisorId,
        weekday: getIsoWeekday(new Date(osloDateTimeToUtc(testDate, 12 * 60))),
        startMinute: 9 * 60,
        endMinute: 15 * 60,
        locationId: firstLocationId,
      })
      .$returningId();
    ruleId = ruleRows[0].id;

    const startAt = osloDateTimeToUtc(testDate, 10 * 60);

    await db.insert(schema.booking).values({
      id: bookingId,
      advisorId,
      studentName: "Test Elev",
      studentEmail: `${MARKER}-student@test.invalid`,
      startAt,
      endAt: new Date(startAt.getTime() + 30 * 60 * 1000),
      durationMinutes: 30,
      status: "booked",
      locationId: firstLocationId,
      locationName: firstLocation.name,
      locationAddress: firstLocation.address,
      manageTokenHash: `${MARKER}-${randomUUID()}`.padEnd(64, "0").slice(0, 64),
    });
  });

  after(async () => {
    if (!canRun || !db) {
      return;
    }

    await db
      .delete(schema.emailOutbox)
      .where(eq(schema.emailOutbox.bookingId, bookingId));
    await db.delete(schema.booking).where(eq(schema.booking.id, bookingId));
    await db
      .delete(schema.availabilityRule)
      .where(eq(schema.availabilityRule.advisorId, advisorId));
    await db.delete(schema.auditLog).where(eq(schema.auditLog.actorUserId, userId));
    await db.delete(schema.advisor).where(eq(schema.advisor.id, advisorId));
    await db
      .delete(schema.location)
      .where(inArray(schema.location.id, [firstLocationId, secondLocationId]));
    await db.delete(schema.user).where(eq(schema.user.id, userId));

    await pool.end();
  });

  it("keeps a booking that already has the right location", async () => {
    const result = await sync.reconcileBookingLocations(advisorId);

    assert.equal(result.checked, 1);
    assert.equal(result.updated, 0);
    assert.equal(result.queued, 0);
  });

  it("moves only changed bookings, queues one email and is idempotent", async () => {
    await db
      .update(schema.availabilityRule)
      .set({ locationId: secondLocationId })
      .where(eq(schema.availabilityRule.id, ruleId));

    const first = await sync.reconcileBookingLocations(advisorId);

    assert.equal(first.updated, 1);
    assert.equal(first.queued, 1);

    const rows = await db
      .select()
      .from(schema.booking)
      .where(eq(schema.booking.id, bookingId));

    assert.equal(rows[0].locationId, secondLocationId);
    assert.equal(rows[0].sequence, 1);

    const second = await sync.reconcileBookingLocations(advisorId);

    assert.equal(second.updated, 0);
    assert.equal(second.queued, 0);

    const outbox = await db
      .select()
      .from(schema.emailOutbox)
      .where(eq(schema.emailOutbox.bookingId, bookingId));

    assert.equal(
      outbox.filter((row) => row.type === "locationChanged").length,
      1,
    );
  });

  it("refuses to deactivate a location used by an active rule", async () => {
    const [current] = await db
      .select()
      .from(schema.location)
      .where(eq(schema.location.id, secondLocationId));

    await assert.rejects(
      locations.updateLocation({
        actorUserId: userId,
        id: secondLocationId,
        input: {
          name: current.name,
          address: current.address,
          onlineUrl: null,
          active: false,
        },
      }),
      (error: unknown) =>
        error instanceof locations.LocationError && error.code === "inUse",
    );
  });
});
