import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import {
  addDays,
  BOOKING_HORIZON_DAYS,
  DEFAULT_BOOKING_DURATION,
} from "./availability";
import { getIsoWeekday, osloDateTimeToUtc, toOsloDateString } from "./time";
import { decryptToken } from "./tokenCrypto";

/**
 * Database tests for the booking lifecycle. They are opt-in because they need a
 * disposable MySQL/MariaDB schema:
 *
 *   TEST_DATABASE_URL=mysql://user:pass@host:3306/test_booking npm run test:db
 *
 * The database name must start with "test" so a misconfigured URL cannot point
 * the tests at development or production data.
 */

const databaseUrl = process.env.TEST_DATABASE_URL;
const MARKER = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// A fixed key is enough for tests. Auto-send is disabled so the background
// worker does not race the assertions on freshly queued rows.
process.env.TOKEN_ENCRYPTION_KEY =
  process.env.TOKEN_ENCRYPTION_KEY ?? "InJLjnYjby4yerDP1lcboV2DAAisocXsGLgQaBdogrI=";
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

type ServiceModule = typeof import("./bookingService");
type DbModule = typeof import("@/lib/db");
type SchemaModule = typeof import("@/db/schema");

let service: ServiceModule;
let db: DbModule["db"];
let pool: DbModule["pool"];
let schema: SchemaModule;

let advisorId: number;
let categoryId: number;
let locationId: number;
let advisorEmail: string;
let studentEmail: string;
let locationName: string;
let testDate: string;

const createdBookingIds: string[] = [];
const createdUserIds: string[] = [];
let minuteCursor = 600;

function nextStartMinute(): number {
  const minute = minuteCursor;

  minuteCursor += 30;

  return minute;
}

function startAtFor(minute: number): string {
  return osloDateTimeToUtc(testDate, minute).toISOString();
}

async function createTestBooking(
  minute = nextStartMinute(),
  replacesToken: string | null = null,
): Promise<Awaited<ReturnType<ServiceModule["createBooking"]>>> {
  const result = await service.createBooking({
    advisorId,
    categoryId,
    startAt: startAtFor(minute),
    durationMinutes: DEFAULT_BOOKING_DURATION,
    studentName: "Test Elev",
    studentEmail,
    reason: "Testgrunn",
    replacesToken,
  });

  createdBookingIds.push(result.bookingId);

  return result;
}

async function bookingRow(id: string) {
  const rows = await db
    .select()
    .from(schema.booking)
    .where(eq(schema.booking.id, id))
    .limit(1);

  return rows[0];
}

async function slotCount(id: string): Promise<number> {
  const rows = await db
    .select({ bookingId: schema.bookingSlot.bookingId })
    .from(schema.bookingSlot)
    .where(eq(schema.bookingSlot.bookingId, id));

  return rows.length;
}

async function outboxRows(id: string) {
  return db
    .select()
    .from(schema.emailOutbox)
    .where(eq(schema.emailOutbox.bookingId, id));
}

function isTokenError(error: unknown): error is InstanceType<ServiceModule["BookingTokenError"]> {
  return error instanceof service.BookingTokenError;
}

const suite = canRun ? describe : describe.skip;

suite("booking management service", () => {
  before(async () => {
    if (!canRun || !databaseUrl) {
      return;
    }

    process.env.DATABASE_URL = databaseUrl;
    process.env.CANCEL_DEADLINE_HOURS = "2";

    db = (await import("@/lib/db")).db;
    pool = (await import("@/lib/db")).pool;
    schema = await import("@/db/schema");
    service = await import("./bookingService");

    await migrate(db, { migrationsFolder: "src/db/migrations" });

    const today = toOsloDateString(new Date());

    // Ten days ahead, inside the booking horizon and far from the deadline.
    testDate = addDays(today, Math.min(10, BOOKING_HORIZON_DAYS - 1));

    const advisorUserId = `${MARKER}-advisor`;
    const advisorUserName = `Test Rådgiver ${MARKER}`;
    advisorEmail = `${MARKER}-advisor@test.invalid`;
    studentEmail = `${MARKER}-student@test.invalid`;
    locationName = `Teststed ${MARKER}`;

    createdUserIds.push(advisorUserId);

    await db.insert(schema.user).values({
      id: advisorUserId,
      name: advisorUserName,
      email: advisorEmail,
      emailVerified: true,
      role: "advisor",
    });

    const advisorRows = await db
      .insert(schema.advisor)
      .values({
        userId: advisorUserId,
        title: "Testrådgiver",
        active: true,
      })
      .$returningId();

    advisorId = advisorRows[0].id;

    const locationRows = await db
      .insert(schema.location)
      .values({
        name: locationName,
        address: "Testveien 1, 2317 Hamar",
        active: true,
      })
      .$returningId();

    locationId = locationRows[0].id;

    const categoryRows = await db
      .insert(schema.category)
      .values({
        name: `Testkategori ${MARKER}`,
        active: true,
      })
      .$returningId();

    categoryId = categoryRows[0].id;

    await db.insert(schema.advisorCategory).values({
      advisorId,
      categoryId,
    });

    await db.insert(schema.availabilityRule).values({
      advisorId,
      weekday: getIsoWeekday(
        new Date(osloDateTimeToUtc(testDate, 12 * 60)),
      ),
      startMinute: 9 * 60,
      endMinute: 15 * 60,
      locationId,
    });
  });

  after(async () => {
    if (!canRun || !db) {
      return;
    }

    if (createdBookingIds.length > 0) {
      await db
        .delete(schema.emailOutbox)
        .where(inArray(schema.emailOutbox.bookingId, createdBookingIds));
      await db
        .delete(schema.bookingSlot)
        .where(inArray(schema.bookingSlot.bookingId, createdBookingIds));
      await db
        .delete(schema.auditLog)
        .where(inArray(schema.auditLog.entityId, createdBookingIds));
      await db
        .delete(schema.booking)
        .where(inArray(schema.booking.id, createdBookingIds));
    }

    await db
      .delete(schema.availabilityRule)
      .where(eq(schema.availabilityRule.advisorId, advisorId));
    await db
      .delete(schema.advisorCategory)
      .where(eq(schema.advisorCategory.advisorId, advisorId));
    await db.delete(schema.advisor).where(eq(schema.advisor.id, advisorId));
    await db.delete(schema.category).where(eq(schema.category.id, categoryId));
    await db.delete(schema.location).where(eq(schema.location.id, locationId));
    await db
      .delete(schema.user)
      .where(inArray(schema.user.id, createdUserIds));

    await pool.end();
  });

  it("looks a booking up by the hash of the token", async () => {
    const created = await createTestBooking();
    const view = await service.getBookingByToken(created.manageToken);

    assert.ok(view);
    assert.equal(view.id, created.bookingId);
    assert.equal(view.studentName, "Test Elev");
    assert.equal(view.advisorName, `Test Rådgiver ${MARKER}`);
    assert.equal(view.advisorTitle, "Testrådgiver");
    assert.equal(view.state, "upcoming");

    const stored = await bookingRow(created.bookingId);

    assert.ok(stored);
    assert.notEqual(stored.manageTokenHash, created.manageToken);
    assert.equal(stored.manageTokenHash.length, 64);
    assert.ok(stored.manageTokenEnc);
    assert.equal(decryptToken(stored.manageTokenEnc), created.manageToken);
  });

  it("returns null for an unknown token", async () => {
    assert.equal(
      await service.getBookingByToken("ukjent-token-som-ikke-finnes"),
      null,
    );
  });

  it("uses the live location and treats an expired link as not found", async () => {
    const created = await createTestBooking();
    const view = await service.getBookingByToken(created.manageToken);

    assert.equal(view?.locationName, locationName);

    const newName = `${locationName} (flyttet)`;

    await db
      .update(schema.location)
      .set({ name: newName })
      .where(eq(schema.location.id, locationId));

    try {
      const moved = await service.getBookingByToken(created.manageToken);

      assert.equal(moved?.locationName, newName);
      assert.equal(
        (await service.getBookingPrefill(created.manageToken))?.studentEmail,
        studentEmail,
      );
    } finally {
      await db
        .update(schema.location)
        .set({ name: locationName })
        .where(eq(schema.location.id, locationId));
    }

    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);

    await db
      .update(schema.booking)
      .set({
        startAt: new Date(eightDaysAgo.getTime() - 30 * 60 * 1000),
        endAt: eightDaysAgo,
        status: "booked",
      })
      .where(eq(schema.booking.id, created.bookingId));

    assert.equal(await service.getBookingByToken(created.manageToken), null);
    assert.equal(await service.getBookingPrefill(created.manageToken), null);
  });

  it("cancels a booking, frees the time and queues one email per recipient", async () => {
    const created = await createTestBooking();
    const reason = "Jeg ble syk.";

    await service.cancelBookingByToken(created.manageToken, reason);

    const stored = await bookingRow(created.bookingId);

    assert.ok(stored);
    assert.equal(stored.status, "cancelledByStudent");
    assert.equal(stored.cancelReason, reason);
    assert.ok(stored.cancelledAt);
    assert.equal(stored.sequence, 1);
    assert.equal(await slotCount(created.bookingId), 0);

    const rows = await outboxRows(created.bookingId);
    const reminders = rows.filter((row) => row.type === "reminder");
    const cancelled = rows.filter((row) => row.type === "cancelled");

    assert.equal(reminders.length, 1);
    assert.equal(reminders[0].status, "skipped");
    assert.equal(cancelled.length, 2);
    assert.deepEqual(
      cancelled.map((row) => row.toEmail).sort(),
      [advisorEmail, studentEmail].sort(),
    );

    const audits = await db
      .select()
      .from(schema.auditLog)
      .where(eq(schema.auditLog.entityId, created.bookingId));

    assert.equal(audits.length, 1);
    assert.equal(audits[0].action, "booking.cancelledByStudent");
  });

  it("is idempotent when the booking is already cancelled", async () => {
    const created = await createTestBooking();

    await service.cancelBookingByToken(created.manageToken);

    const beforeRows = await outboxRows(created.bookingId);

    await assert.rejects(
      service.cancelBookingByToken(created.manageToken),
      (error: unknown) =>
        isTokenError(error) && error.code === "alreadyCancelled",
    );

    const afterRows = await outboxRows(created.bookingId);

    assert.equal(afterRows.length, beforeRows.length);
    assert.equal(
      (await bookingRow(created.bookingId))?.sequence,
      1,
      "the sequence must not increase twice",
    );
  });

  it("lets exactly one of two concurrent cancellations win", async () => {
    const created = await createTestBooking();

    const results = await Promise.allSettled([
      service.cancelBookingByToken(created.manageToken),
      service.cancelBookingByToken(created.manageToken),
    ]);
    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );

    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.ok(
      isTokenError(rejected[0].reason) &&
        rejected[0].reason.code === "alreadyCancelled",
    );

    const rows = await outboxRows(created.bookingId);

    assert.equal(rows.filter((row) => row.type === "cancelled").length, 2);
    assert.equal(
      (await bookingRow(created.bookingId))?.sequence,
      1,
    );
  });

  it("refuses to cancel inside the deadline", async () => {
    const created = await createTestBooking();
    const inOneHour = new Date(Date.now() + 60 * 60 * 1000);

    await db
      .update(schema.booking)
      .set({
        startAt: new Date(inOneHour.getTime()),
        endAt: new Date(inOneHour.getTime() + 30 * 60 * 1000),
      })
      .where(eq(schema.booking.id, created.bookingId));

    await assert.rejects(
      service.cancelBookingByToken(created.manageToken),
      (error: unknown) => isTokenError(error) && error.code === "tooLate",
    );

    const stored = await bookingRow(created.bookingId);

    assert.equal(stored?.status, "booked");
    assert.ok((await slotCount(created.bookingId)) > 0);
    assert.equal(
      (await outboxRows(created.bookingId)).filter(
        (row) => row.type === "cancelled",
      ).length,
      0,
    );
  });

  it("changes a booking by freeing the old time first, even when it overlaps", async () => {
    const minute = nextStartMinute();
    const oldBooking = await createTestBooking(minute);
    const newBooking = await createTestBooking(minute, oldBooking.manageToken);

    assert.notEqual(newBooking.bookingId, oldBooking.bookingId);

    const oldRow = await bookingRow(oldBooking.bookingId);
    const newRow = await bookingRow(newBooking.bookingId);

    assert.equal(oldRow?.status, "cancelledByStudent");
    assert.equal(oldRow?.cancelReason, "Endret til ny tid");
    assert.equal(oldRow?.sequence, 1);
    assert.equal(await slotCount(oldBooking.bookingId), 0);
    assert.equal(newRow?.status, "booked");
    assert.equal(newRow?.replacesBookingId, oldBooking.bookingId);
    assert.equal(newRow?.sequence, 0);
    assert.equal(await slotCount(newBooking.bookingId), 2);

    const oldRows = await outboxRows(oldBooking.bookingId);
    const newRows = await outboxRows(newBooking.bookingId);
    const changed = newRows.filter((row) => row.type === "changed");

    assert.equal(
      oldRows.filter((row) => row.type === "cancelled").length,
      0,
      "a change must not queue a separate cancellation",
    );
    assert.equal(
      oldRows.find((row) => row.type === "reminder")?.status,
      "skipped",
    );
    assert.equal(changed.length, 2);
    assert.deepEqual(
      changed.map((row) => row.toEmail).sort(),
      [advisorEmail, studentEmail].sort(),
    );
    assert.equal(
      changed.filter((row) => row.toEmail === studentEmail).length,
      1,
    );
    assert.equal(
      newRows.find((row) => row.type === "reminder")?.status,
      "pending",
    );
  });

  it("keeps the old booking untouched when the new time fails", async () => {
    const oldBooking = await createTestBooking(nextStartMinute());

    await assert.rejects(
      service.createBooking({
        advisorId,
        categoryId,
        // 08:00 is outside the 09:00–15:00 availability rule.
        startAt: startAtFor(8 * 60),
        durationMinutes: DEFAULT_BOOKING_DURATION,
        studentName: "Test Elev",
        studentEmail,
        replacesToken: oldBooking.manageToken,
      }),
      (error: unknown) =>
        error instanceof service.BookingError &&
        error.code === "slotUnavailable",
    );

    const oldRow = await bookingRow(oldBooking.bookingId);

    assert.equal(oldRow?.status, "booked");
    assert.equal(oldRow?.sequence, 0);
    assert.ok((await slotCount(oldBooking.bookingId)) > 0);
    assert.equal(
      (await outboxRows(oldBooking.bookingId)).filter(
        (row) => row.type === "changed",
      ).length,
      0,
    );
  });
});
