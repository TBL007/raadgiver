import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { and, eq, inArray, like } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { buildManageUrl } from "./appUrl";
import type { MailMessage } from "./mail";
import { generateManageToken, hashManageToken } from "./token";
import { encryptToken } from "./tokenCrypto";

/**
 * Outbox tests need a disposable database:
 *
 *   TEST_DATABASE_URL=mysql://user:pass@host:3306/test_booking npm run test:db
 *
 * The name must start with "test" so a wrong URL cannot touch real data.
 */

const databaseUrl = process.env.TEST_DATABASE_URL;
const MARKER = `outbox-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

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

type DbModule = typeof import("@/lib/db");
type SchemaModule = typeof import("@/db/schema");
type OutboxModule = typeof import("./outbox");
type MailSender = (message: MailMessage) => Promise<unknown>;

let db: DbModule["db"];
let pool: DbModule["pool"];
let schema: SchemaModule;
let outbox: OutboxModule;

let advisorId: number;
let locationId: number;
let advisorUserId: string;
let advisorEmail: string;
let studentEmail: string;
let token: string;

const bookingIds: string[] = [];
const sessionIds: string[] = [];
const verificationIds: string[] = [];

let minuteOffset = 0;

function futureStart(hoursAhead = 48): Date {
  const start = new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
  start.setUTCSeconds(0, 0);
  // Keep every fixture on a distinct minute to avoid slot-like clashes.
  start.setUTCMinutes(start.getUTCMinutes() + minuteOffset);
  minuteOffset += 1;

  return start;
}

type BookingFixtureOptions = {
  status?: (typeof schema.bookingStatusValues)[number];
  startAt?: Date;
  durationMinutes?: number;
  createdAt?: Date;
  manageToken?: string | null;
  studentEmail?: string;
};

async function createBookingFixture(
  options: BookingFixtureOptions = {},
) {
  const id = randomUUID();
  const startAt = options.startAt ?? futureStart();
  const durationMinutes = options.durationMinutes ?? 30;
  const endAt = new Date(startAt.getTime() + durationMinutes * 60 * 1000);
  const manageToken = options.manageToken === undefined ? token : options.manageToken;
  const email = options.studentEmail ?? studentEmail;

  await db.insert(schema.booking).values({
    id,
    advisorId,
    studentName: "Test Elev",
    studentEmail: email,
    startAt,
    endAt,
    durationMinutes,
    categoryName: "Testkategori",
    reason: "Testgrunn",
    status: options.status ?? "booked",
    locationId,
    locationName: `Teststed ${MARKER}`,
    locationAddress: "Testveien 1, 2317 Hamar",
    manageTokenHash: hashManageToken(generateManageToken()),
    manageTokenEnc: manageToken ? encryptToken(manageToken) : null,
    createdAt: options.createdAt,
  });

  bookingIds.push(id);

  return { id, startAt, endAt, studentEmail: email };
}

type OutboxFixtureOptions = {
  type: (typeof schema.emailTypeValues)[number];
  toEmail?: string;
  status?: (typeof schema.emailStatusValues)[number];
  sendAfter?: Date;
  createdAt?: Date;
  claimedAt?: Date | null;
  attempts?: number;
};

async function createOutboxFixture(
  bookingId: string,
  options: OutboxFixtureOptions,
) {
  const [row] = await db
    .insert(schema.emailOutbox)
    .values({
      bookingId,
      type: options.type,
      toEmail: options.toEmail ?? studentEmail,
      status: options.status ?? "pending",
      attempts: options.attempts ?? 0,
      sendAfter: options.sendAfter ?? new Date(Date.now() - 60 * 1000),
      claimedAt: options.claimedAt ?? null,
      createdAt: options.createdAt,
    })
    .$returningId();

  return row.id;
}

async function outboxRow(id: number) {
  const rows = await db
    .select()
    .from(schema.emailOutbox)
    .where(eq(schema.emailOutbox.id, id))
    .limit(1);

  return rows[0];
}

const suite = canRun ? describe : describe.skip;

suite("email outbox", () => {
  before(async () => {
    if (!canRun || !databaseUrl) {
      return;
    }

    process.env.DATABASE_URL = databaseUrl;

    db = (await import("@/lib/db")).db;
    pool = (await import("@/lib/db")).pool;
    schema = await import("@/db/schema");
    outbox = await import("./outbox");

    await migrate(db, { migrationsFolder: "src/db/migrations" });

    advisorUserId = `${MARKER}-advisor`;
    advisorEmail = `${MARKER}-advisor@test.invalid`;
    studentEmail = `${MARKER}-student@test.invalid`;
    token = generateManageToken();

    await db.insert(schema.user).values({
      id: advisorUserId,
      name: `Test Rådgiver ${MARKER}`,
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
        name: `Teststed ${MARKER}`,
        address: "Testveien 1, 2317 Hamar",
        active: true,
      })
      .$returningId();

    locationId = locationRows[0].id;
  });

  beforeEach(async () => {
    if (!canRun || !db) {
      return;
    }

    // Each test starts with a clean queue so leftover rows from an earlier
    // test cannot be claimed by this test's worker.
    await db
      .update(schema.emailOutbox)
      .set({ status: "skipped", claimedAt: null })
      .where(inArray(schema.emailOutbox.status, ["pending", "sending"]));
  });

  after(async () => {
    if (!canRun || !db) {
      return;
    }

    if (bookingIds.length > 0) {
      await db
        .delete(schema.auditLog)
        .where(inArray(schema.auditLog.entityId, bookingIds));
      await db
        .delete(schema.booking)
        .where(inArray(schema.booking.id, bookingIds));
    }

    await db
      .delete(schema.auditLog)
      .where(
        and(
          eq(schema.auditLog.action, "system.cleanup"),
          like(schema.auditLog.entityId, "cleanup"),
        ),
      );

    if (sessionIds.length > 0) {
      await db
        .delete(schema.session)
        .where(inArray(schema.session.id, sessionIds));
    }

    if (verificationIds.length > 0) {
      await db
        .delete(schema.verification)
        .where(inArray(schema.verification.id, verificationIds));
    }

    await db.delete(schema.advisor).where(eq(schema.advisor.id, advisorId));
    await db.delete(schema.location).where(eq(schema.location.id, locationId));
    await db.delete(schema.user).where(eq(schema.user.id, advisorUserId));

    await pool.end();
  });

  it("enqueues the same message only once", async () => {
    const created = await createBookingFixture();
    const input = {
      bookingId: created.id,
      type: "confirmation" as const,
      toEmail: studentEmail,
      sendAfter: new Date(Date.now() - 60 * 1000),
    };

    assert.equal(await outbox.enqueueEmail(input), true);
    assert.equal(await outbox.enqueueEmail(input), false);

    const rows = await db
      .select()
      .from(schema.emailOutbox)
      .where(eq(schema.emailOutbox.bookingId, created.id));

    assert.equal(rows.length, 1);
  });

  it("sends every claimed row exactly once when two workers overlap", async () => {
    const created = await createBookingFixture();
    const types = [
      "confirmation",
      "changed",
      "cancelled",
      "locationChanged",
      "reminder",
    ] as const;

    for (const type of types) {
      await createOutboxFixture(created.id, { type });
    }

    const sent: string[] = [];
    const sender: MailSender = async (message) => {
      sent.push(message.to);
    };

    const [first, second] = await Promise.all([
      outbox.processOutbox({ sender }),
      outbox.processOutbox({ sender }),
    ]);

    assert.equal(first.claimed + second.claimed, types.length);
    assert.equal(first.sent + second.sent, types.length);
    assert.equal(sent.length, types.length);

    const rows = await db
      .select()
      .from(schema.emailOutbox)
      .where(eq(schema.emailOutbox.bookingId, created.id));

    assert.equal(rows.filter((row) => row.status === "sent").length, types.length);
  });

  it("reclaims a row stuck in sending, but not a fresh claim", async () => {
    const created = await createBookingFixture();
    const now = new Date();
    const staleId = await createOutboxFixture(created.id, {
      type: "confirmation",
      status: "sending",
      claimedAt: new Date(now.getTime() - 11 * 60 * 1000),
    });
    const freshId = await createOutboxFixture(created.id, {
      type: "changed",
      status: "sending",
      claimedAt: new Date(now.getTime() - 5 * 60 * 1000),
    });

    let calls = 0;
    const result = await outbox.processOutbox({
      now,
      sender: async () => {
        calls += 1;
      },
    });

    assert.equal(result.sent, 1);
    assert.equal(calls, 1);
    assert.equal((await outboxRow(staleId))?.status, "sent");
    assert.equal((await outboxRow(freshId))?.status, "sending");
  });

  it("backs off, then fails after five attempts", async () => {
    const created = await createBookingFixture();
    const id = await createOutboxFixture(created.id, { type: "confirmation" });
    const start = new Date();
    const sender: MailSender = async () => {
      throw Object.assign(new Error("midlertidig feil"), {
        code: "EENVELOPE",
      });
    };

    const delays = [2, 10, 30, 120];

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const at = new Date(
        start.getTime() + delays.slice(0, attempt - 1).reduce((a, b) => a + b, 0) * 60 * 1000,
      );
      const result = await outbox.processOutbox({ now: at, sender });

      assert.equal(result.retried, 1);
      const row = await outboxRow(id);

      assert.equal(row?.status, "pending");
      assert.equal(row?.attempts, attempt);
      assert.equal(row?.lastError, "EENVELOPE");
      // MariaDB datetime has one-second precision, so compare whole seconds.
      assert.equal(
        Math.floor((row?.sendAfter.getTime() ?? 0) / 1000),
        Math.floor((at.getTime() + delays[attempt - 1] * 60 * 1000) / 1000),
      );
      assert.ok(!row?.lastError?.includes(token));
    }

    const totalDelay = delays.reduce((a, b) => a + b, 0);
    const result = await outbox.processOutbox({
      now: new Date(start.getTime() + totalDelay * 60 * 1000),
      sender,
    });

    assert.equal(result.failed, 1);
    assert.equal((await outboxRow(id))?.status, "failed");
    assert.equal((await outboxRow(id))?.attempts, 5);
  });

  it("skips a reminder when the booking was cancelled", async () => {
    const created = await createBookingFixture({
      status: "cancelledByStudent",
    });
    const id = await createOutboxFixture(created.id, { type: "reminder" });

    let calls = 0;
    const result = await outbox.processOutbox({
      sender: async () => {
        calls += 1;
      },
    });

    assert.equal(result.skipped, 1);
    assert.equal(calls, 0);
    assert.equal((await outboxRow(id))?.status, "skipped");

    const stored = await db
      .select()
      .from(schema.booking)
      .where(eq(schema.booking.id, created.id))
      .limit(1);

    assert.equal(stored[0].reminderSentAt, null);
  });

  it("skips a row without a usable address", async () => {
    const created = await createBookingFixture();
    const id = await createOutboxFixture(created.id, {
      type: "confirmation",
      toEmail: "",
    });

    let calls = 0;
    const result = await outbox.processOutbox({
      sender: async () => {
        calls += 1;
      },
    });

    assert.equal(result.skipped, 1);
    assert.equal(calls, 0);
    assert.equal((await outboxRow(id))?.status, "skipped");
  });

  it("marks the booking as reminded after a successful reminder", async () => {    const startAt = new Date(Date.now() + 20 * 60 * 60 * 1000);
    const created = await createBookingFixture({ startAt });
    const id = await createOutboxFixture(created.id, { type: "reminder" });

    let messageText = "";
    const now = new Date();
    const result = await outbox.processOutbox({
      now,
      sender: async (message) => {
        messageText = message.text;
      },
    });

    assert.equal(result.sent, 1);
    assert.match(messageText, /påminnelse om timen din/);
    assert.match(messageText, /Bruk lenken i bekreftelsen din\.|https?:\/\//);

    assert.equal((await outboxRow(id))?.status, "sent");
    assert.ok((await outboxRow(id))?.sentAt);

    const stored = await db
      .select()
      .from(schema.booking)
      .where(eq(schema.booking.id, created.id))
      .limit(1);

    assert.equal(
      Math.floor((stored[0].reminderSentAt?.getTime() ?? 0) / 1000),
      Math.floor(now.getTime() / 1000),
    );
  });

  it("includes the personal link when the token can be decrypted", async () => {
    const created = await createBookingFixture();
    await createOutboxFixture(created.id, { type: "confirmation" });

    let messageText = "";
    await outbox.processOutbox({
      sender: async (message) => {
        messageText = message.text;
      },
    });

    assert.ok(messageText.includes(buildManageUrl(token)));
  });

  it("falls back to the confirmation when no token is stored", async () => {
    const created = await createBookingFixture({ manageToken: null });
    await createOutboxFixture(created.id, { type: "confirmation" });

    let messageText = "";
    await outbox.processOutbox({
      sender: async (message) => {
        messageText = message.text;
      },
    });

    assert.match(messageText, /Bruk lenken i bekreftelsen din\./);
  });

  it("stops on an SMTP login failure and keeps the rows pending", async () => {
    const created = await createBookingFixture();
    const firstId = await createOutboxFixture(created.id, {
      type: "confirmation",
    });
    const secondId = await createOutboxFixture(created.id, {
      type: "changed",
    });

    let calls = 0;
    const result = await outbox.processOutbox({
      sender: async () => {
        calls += 1;
        throw Object.assign(new Error("Invalid login"), { code: "EAUTH" });
      },
    });

    assert.equal(result.aborted, true);
    assert.equal(calls, 1);

    for (const id of [firstId, secondId]) {
      const row = await outboxRow(id);

      assert.equal(row?.status, "pending");
      assert.equal(row?.attempts, 0);
      assert.equal(row?.claimedAt, null);
    }
  });

  it("queues missed reminders only for eligible bookings", async () => {
    const now = new Date();
    const startAt = new Date(now.getTime() + 12 * 60 * 60 * 1000);
    const eligible = await createBookingFixture({
      startAt,
      createdAt: new Date(startAt.getTime() - 30 * 60 * 60 * 1000),
    });
    const tooYoung = await createBookingFixture({
      startAt,
      createdAt: new Date(startAt.getTime() - 24 * 60 * 60 * 1000),
    });
    const alreadyQueued = await createBookingFixture({
      startAt,
      createdAt: new Date(startAt.getTime() - 30 * 60 * 60 * 1000),
    });

    await createOutboxFixture(alreadyQueued.id, {
      type: "reminder",
      sendAfter: new Date(now.getTime() + 60 * 60 * 1000),
    });

    const first = await outbox.queueMissedReminders(now);

    assert.equal(first.queued, 1);

    const eligibleRows = await db
      .select()
      .from(schema.emailOutbox)
      .where(eq(schema.emailOutbox.bookingId, eligible.id));

    assert.equal(eligibleRows.length, 1);
    assert.equal(eligibleRows[0].type, "reminder");

    const youngRows = await db
      .select()
      .from(schema.emailOutbox)
      .where(eq(schema.emailOutbox.bookingId, tooYoung.id));

    assert.equal(youngRows.length, 0);

    const second = await outbox.queueMissedReminders(now);

    assert.equal(second.queued, 0);
  });

  it("cleanup removes only data past its retention", async () => {
    const now = new Date();
    const oldStart = new Date(now.getTime() - 400 * 24 * 60 * 60 * 1000);
    const oldBooking = await createBookingFixture({ startAt: oldStart });
    const recentBooking = await createBookingFixture();
    const oldEmail = await createOutboxFixture(recentBooking.id, {
      type: "confirmation",
      status: "sent",
      createdAt: new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000),
    });
    const newEmail = await createOutboxFixture(recentBooking.id, {
      type: "reminder",
      status: "pending",
      createdAt: now,
    });

    const expiredSessionId = `${MARKER}-session-old`;
    const validSessionId = `${MARKER}-session-new`;

    sessionIds.push(expiredSessionId, validSessionId);

    await db.insert(schema.session).values([
      {
        id: expiredSessionId,
        userId: advisorUserId,
        token: `${MARKER}-expired-session-token`,
        expiresAt: new Date(now.getTime() - 60 * 60 * 1000),
      },
      {
        id: validSessionId,
        userId: advisorUserId,
        token: `${MARKER}-valid-session-token`,
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      },
    ]);

    const expiredVerificationId = `${MARKER}-verification-old`;
    const validVerificationId = `${MARKER}-verification-new`;

    verificationIds.push(expiredVerificationId, validVerificationId);

    await db.insert(schema.verification).values([
      {
        id: expiredVerificationId,
        identifier: `${MARKER}-old@test.invalid`,
        value: "old",
        expiresAt: new Date(now.getTime() - 60 * 60 * 1000),
      },
      {
        id: validVerificationId,
        identifier: `${MARKER}-new@test.invalid`,
        value: "new",
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      },
    ]);

    const result = await outbox.cleanupOldData(now);

    assert.ok(result.bookings >= 1);
    assert.ok(result.sessions >= 1);
    assert.ok(result.verifications >= 1);

    const remainingBookings = await db
      .select({ id: schema.booking.id })
      .from(schema.booking)
      .where(inArray(schema.booking.id, [oldBooking.id, recentBooking.id]));

    assert.deepEqual(
      remainingBookings.map((row) => row.id),
      [recentBooking.id],
    );

    assert.equal(await outboxRow(oldEmail), undefined);
    assert.ok(await outboxRow(newEmail));

    const remainingSessions = await db
      .select({ id: schema.session.id })
      .from(schema.session)
      .where(inArray(schema.session.id, [expiredSessionId, validSessionId]));

    assert.deepEqual(
      remainingSessions.map((row) => row.id),
      [validSessionId],
    );

    const remainingVerifications = await db
      .select({ id: schema.verification.id })
      .from(schema.verification)
      .where(
        inArray(schema.verification.id, [
          expiredVerificationId,
          validVerificationId,
        ]),
      );

    assert.deepEqual(
      remainingVerifications.map((row) => row.id),
      [validVerificationId],
    );

    const audits = await db
      .select()
      .from(schema.auditLog)
      .where(eq(schema.auditLog.action, "system.cleanup"));

    assert.ok(audits.length >= 1);
    assert.equal(audits[audits.length - 1].actorUserId, null);
  });
});
