import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "@/db/schema";
import type { BookingStatus } from "@/db/schema";
import { computeDayIntervals, eachDate, type MinuteInterval } from "@/lib/availability";
import { getOsloParts, osloDateTimeToUtc, toOsloDateString } from "@/lib/time";
import { encryptToken } from "@/lib/tokenCrypto";
import { generateManageToken, hashManageToken } from "@/lib/token";
import { createRandom } from "./seedRandom";

/**
 * Development bookings for the seed. Everything is deterministic through
 * mulberry32 with a fixed seed, and every date is relative to "now" so the data
 * never goes stale. Rows are marked by the student email domain
 * `seed.example.test` and are deleted and recreated on every run.
 */

export const SEED_STUDENT_DOMAIN = "seed.example.test";

type SeedDb = MySql2Database<typeof schema>;

export type SeedRule = {
  advisorId: number;
  weekday: number;
  startMinute: number;
  endMinute: number;
  locationId: number;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
};

export type SeedException = {
  advisorId: number;
  date: string;
  type: "blocked" | "extra" | "locationOverride";
  startMinute: number | null;
  endMinute: number | null;
  locationId: number | null;
  note: string | null;
};

export type SeedBookingsOptions = {
  db: SeedDb;
  now: Date;
  adminUserId: string;
  advisors: Array<{ id: number; userId: string; name: string; email: string }>;
  categoryIdsByAdvisorId: Map<number, number[]>;
  locations: Array<{ id: number; name: string }>;
  rules: SeedRule[];
  exceptions: SeedException[];
};

export type SeedBookingsResult = {
  counts: Record<string, number>;
  links: Array<{ label: string; url: string }>;
  extraExceptions: SeedException[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DURATIONS = [15, 30, 45] as const;
type Duration = (typeof DURATIONS)[number];

const STUDENT_NAMES = [
  "Amina Hassan",
  "Anders Bakken",
  "Astrid Løken",
  "Brage Solheim",
  "Emilie Fjeld",
  "Erika Nyhus",
  "Fredrik Aasen",
  "Hedda Molden",
  "Henrik Sandvik",
  "Ida Mari Torgersen",
  "Iselin Røe",
  "Jonas Kvam",
  "Kasper Lund",
  "Lea Myrvang",
  "Magnus Haug",
  "Maja Kristoffersen",
  "Mathias Rindal",
  "Nora Bakkerud",
  "Oda Skaret",
  "Oskar Lindstad",
  "Sander Vestli",
  "Sara Nøttestad",
  "Sofie Hammer",
  "Tobias Granli",
  "Vilde Nordseth",
  "Yusuf Omar",
];

const REASONS = [
  "Usikker på valg av studie etter vg3",
  "Trenger hjelp med CV og jobbsøknad",
  "Spørsmål om opptakskrav til ingeniørstudiet",
  "Vurderer lærlingplass i stedet for studiespesialisering",
  "Hvordan søke om stipend og lån?",
  "Sliter med motivasjonen og vil snakke med noen",
  "Vil vite mer om utdanning i utlandet",
  "Hvilke fag trenger jeg for å bli sykepleier?",
  "Har fått avslag og vet ikke hva jeg gjør videre",
  "Trenger hjelp til å velge programområde for vg2",
  "Spørsmål om praksisplass og fagbrev",
  "Ønsker å bytte studieretning",
];

const CANCEL_REASONS = [
  "Fikk time på en annen skole",
  "Sykdom",
  "Måtte på jobb",
  "Fant ut at jeg ikke trenger hjelp likevel",
];

type Occupied = Map<number, Set<number>>;

type Slot = {
  startAt: Date;
  endAt: Date;
  locationId: number;
};

type BookingSpec = {
  id: string;
  advisorId: number;
  status: BookingStatus;
  slot: Slot;
  durationMinutes: Duration;
  categoryId: number;
  studentName: string;
  studentEmail: string;
  reason: string | null;
  createdAt: Date;
  sequence: number;
  cancelledAt: Date | null;
  cancelReason: string | null;
  reminderSentAt: Date | null;
  replacesBookingId: string | null;
  token: string;
};

function minutesToDate(now: Date): number {
  const parts = getOsloParts(now);

  return parts.hour * 60 + parts.minute;
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

function slugify(name: string): string {
  return name
    .toLocaleLowerCase("nb-NO")
    .replaceAll("æ", "ae")
    .replaceAll("ø", "o")
    .replaceAll("å", "a")
    .replaceAll(/[^a-z]+/g, ".")
    .replaceAll(/^\.|\.$/g, "");
}

/** Checks every 15-minute slot of the appointment against the occupied set. */
function isFree(
  occupied: Occupied,
  advisorId: number,
  startAt: Date,
  durationMinutes: number,
): boolean {
  const taken = occupied.get(advisorId) ?? new Set<number>();

  for (let minute = 0; minute < durationMinutes; minute += 15) {
    if (taken.has(startAt.getTime() + minute * 60 * 1000)) {
      return false;
    }
  }

  return true;
}

function occupy(
  occupied: Occupied,
  advisorId: number,
  startAt: Date,
  durationMinutes: number,
): void {
  const taken = occupied.get(advisorId) ?? new Set<number>();
  occupied.set(advisorId, taken);

  for (let minute = 0; minute < durationMinutes; minute += 15) {
    taken.add(startAt.getTime() + minute * 60 * 1000);
  }
}

type Finder = {
  advisorId: number;
  minTime: Date;
  maxTime: Date;
  durationMinutes: Duration;
};

/**
 * Finds a free start time inside the advisor's real availability between two
 * instants, so seeded bookings follow exactly the same rules as the app.
 */
function findSlot(
  options: SeedBookingsOptions,
  occupied: Occupied,
  finder: Finder,
  random: ReturnType<typeof createRandom>,
): Slot | null {
  const rules = options.rules
    .filter((rule) => rule.advisorId === finder.advisorId && rule.active)
    .map((rule) => ({
      weekday: rule.weekday,
      startMinute: rule.startMinute,
      endMinute: rule.endMinute,
      locationId: rule.locationId,
      validFrom: rule.validFrom,
      validTo: rule.validTo,
    }));
  const exceptions = options.exceptions
    .filter((exception) => exception.advisorId === finder.advisorId)
    .map((exception) => ({
      date: exception.date,
      startMinute: exception.startMinute,
      endMinute: exception.endMinute,
      locationId: exception.locationId,
      isAvailable: exception.type !== "blocked",
    }));

  const from = toOsloDateString(finder.minTime);
  const to = toOsloDateString(finder.maxTime);
  const days = eachDate(from, to, 90);

  for (const date of random.shuffle(days)) {
    const intervals = computeDayIntervals(date, rules, exceptions).filter(
      (interval): interval is MinuteInterval & { locationId: number } =>
        interval.locationId !== null,
    );

    const candidates: Array<{ startAt: Date; locationId: number }> = [];

    for (const interval of intervals) {
      for (
        let minute = interval.startMinute;
        minute + finder.durationMinutes <= interval.endMinute;
        minute += 15
      ) {
        const startAt = osloDateTimeToUtc(date, minute);

        if (
          startAt.getTime() < finder.minTime.getTime() ||
          startAt.getTime() > finder.maxTime.getTime()
        ) {
          continue;
        }

        if (!isFree(occupied, finder.advisorId, startAt, finder.durationMinutes)) {
          continue;
        }

        candidates.push({ startAt, locationId: interval.locationId });
      }
    }

    if (candidates.length > 0) {
      const chosen = random.pick(candidates);

      occupy(occupied, finder.advisorId, chosen.startAt, finder.durationMinutes);

      return {
        startAt: chosen.startAt,
        endAt: addMinutes(chosen.startAt, finder.durationMinutes),
        locationId: chosen.locationId,
      };
    }
  }

  return null;
}

/** Deletes earlier seeded bookings and their audit rows, then starts clean. */
async function clearSeededBookings(db: SeedDb): Promise<void> {
  const old = await db
    .select({ id: schema.booking.id })
    .from(schema.booking)
    .where(like(schema.booking.studentEmail, `%@${SEED_STUDENT_DOMAIN}`));

  if (old.length === 0) {
    return;
  }

  const ids = old.map((row) => row.id);

  // Slots and outbox rows go with the booking through ON DELETE CASCADE.
  await db.delete(schema.booking).where(inArray(schema.booking.id, ids));
  await db.delete(schema.auditLog).where(inArray(schema.auditLog.entityId, ids));
}

type Plan = {
  status: BookingStatus;
  window: "past" | "future" | "todayLater" | "locked" | "tomorrow";
  duration?: Duration;
  reasonChance?: number;
  replace?: boolean;
};

function buildPlan(): Plan[] {
  const plan: Plan[] = [];

  for (let index = 0; index < 20; index += 1) {
    plan.push({ status: "completed", window: "past" });
  }

  for (let index = 0; index < 3; index += 1) {
    plan.push({ status: "noShow", window: "past" });
  }

  for (let index = 0; index < 6; index += 1) {
    plan.push({
      status: "cancelledByStudent",
      window: index < 3 ? "past" : "future",
    });
  }

  for (let index = 0; index < 4; index += 1) {
    plan.push({
      status: "cancelledByAdvisor",
      window: index < 2 ? "past" : "future",
    });
  }

  plan.push({ status: "booked", window: "locked", duration: 30 });
  plan.push({ status: "booked", window: "todayLater", duration: 30 });

  for (let index = 0; index < 3; index += 1) {
    plan.push({ status: "booked", window: "tomorrow" });
  }

  for (let index = 0; index < 21; index += 1) {
    plan.push({ status: "booked", window: "future" });
  }

  // Three replaced pairs: the new booking points at the old cancelled one.
  for (let index = 0; index < 3; index += 1) {
    plan.push({ status: "cancelledByStudent", window: "past", replace: true });
  }

  for (let index = 0; index < 3; index += 1) {
    plan.push({ status: "booked", window: "future", replace: true });
  }

  return plan;
}

type OutboxInsert = typeof schema.emailOutbox.$inferInsert;

async function insertChunks<T>(
  rows: T[],
  insert: (chunk: T[]) => Promise<unknown>,
  size = 40,
): Promise<void> {
  for (let index = 0; index < rows.length; index += size) {
    await insert(rows.slice(index, index + size));
  }
}

/** Outbox rows that mirror each booking's history, without duplicate keys. */
async function seedOutbox(
  options: SeedBookingsOptions,
  specs: BookingSpec[],
): Promise<number> {
  const rows: OutboxInsert[] = [];
  const advisorEmail = (advisorId: number) =>
    options.advisors.find((item) => item.id === advisorId)?.email ??
    `radgiver@example.test`;

  const upcoming = specs
    .filter((spec) => spec.status === "booked" && spec.slot.startAt > options.now)
    .sort((a, b) => b.slot.startAt.getTime() - a.slot.startAt.getTime());
  const pendingConfirmation = new Set(upcoming.slice(0, 2).map((spec) => spec.id));

  for (const spec of specs) {
    const cancelled =
      spec.status === "cancelledByStudent" ||
      spec.status === "cancelledByAdvisor";
    const isPending = pendingConfirmation.has(spec.id);

    rows.push({
      bookingId: spec.id,
      type: "confirmation",
      toEmail: spec.studentEmail,
      status: isPending ? "pending" : "sent",
      sendAfter: spec.createdAt,
      sentAt: isPending ? null : spec.createdAt,
    });

    if (cancelled) {
      rows.push({
        bookingId: spec.id,
        type: "reminder",
        toEmail: spec.studentEmail,
        status: "skipped",
        sendAfter: spec.cancelledAt ?? spec.createdAt,
      });
    } else if (spec.reminderSentAt) {
      rows.push({
        bookingId: spec.id,
        type: "reminder",
        toEmail: spec.studentEmail,
        status: "sent",
        sendAfter: spec.reminderSentAt,
        sentAt: spec.reminderSentAt,
      });
    } else if (
      spec.status === "booked" &&
      spec.slot.startAt > options.now &&
      spec.slot.startAt.getTime() - options.now.getTime() <= 24 * 60 * 60 * 1000
    ) {
      rows.push({
        bookingId: spec.id,
        type: "reminder",
        toEmail: spec.studentEmail,
        status: "pending",
        sendAfter: options.now,
      });
    }

    if (spec.status === "cancelledByStudent" || spec.status === "cancelledByAdvisor") {
      const sendAfter = spec.cancelledAt ?? spec.createdAt;

      rows.push({
        bookingId: spec.id,
        type: "cancelled",
        toEmail: spec.studentEmail,
        status: "sent",
        sendAfter,
        sentAt: sendAfter,
      });
    }

    if (spec.status === "cancelledByAdvisor") {
      rows.push({
        bookingId: spec.id,
        type: "cancelled",
        toEmail: advisorEmail(spec.advisorId),
        status: "sent",
        sendAfter: addMinutes(spec.cancelledAt ?? spec.createdAt, 1),
        sentAt: spec.cancelledAt ?? spec.createdAt,
      });
    }

    if (spec.replacesBookingId) {
      rows.push({
        bookingId: spec.id,
        type: "changed",
        toEmail: spec.studentEmail,
        status: "sent",
        sendAfter: spec.createdAt,
        sentAt: spec.createdAt,
      });
    }
  }

  const completed = specs.filter((spec) => spec.status === "completed");

  if (completed[0]) {
    const sendAfter = addMinutes(completed[0].createdAt, 30);

    rows.push({
      bookingId: completed[0].id,
      type: "locationChanged",
      toEmail: completed[0].studentEmail,
      status: "sent",
      sendAfter,
      sentAt: sendAfter,
    });
  }

  if (completed[1]) {
    rows.push({
      bookingId: completed[1].id,
      type: "confirmation",
      toEmail: completed[1].studentEmail,
      status: "failed",
      attempts: 5,
      lastError: "ETIMEDOUT (421)",
      sendAfter: addMinutes(completed[1].createdAt, 5),
    });
  }

  const seen = new Set<string>();
  const unique = rows.filter((row) => {
    const key = [row.bookingId, row.type, row.toEmail, row.sendAfter].join("|");

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });

  await insertChunks(unique, (chunk) => options.db.insert(schema.emailOutbox).values(chunk));

  return unique.length;
}

/** One audit row per cancellation, status change, replacement and admin action. */
async function seedAudit(
  options: SeedBookingsOptions,
  specs: BookingSpec[],
): Promise<number> {
  const rows: Array<typeof schema.auditLog.$inferInsert> = [];
  const advisorUserId = (advisorId: number) =>
    options.advisors.find((item) => item.id === advisorId)?.userId ?? null;

  for (const spec of specs) {
    if (spec.status === "cancelledByStudent") {
      rows.push({
        actorUserId: null,
        action: "booking.cancelledByStudent",
        entityType: "booking",
        entityId: spec.id,
        metadata: { reason: spec.cancelReason },
      });
    }

    if (spec.status === "cancelledByAdvisor") {
      rows.push({
        actorUserId: advisorUserId(spec.advisorId),
        action: "booking.cancelledByAdvisor",
        entityType: "booking",
        entityId: spec.id,
        metadata: { reason: spec.cancelReason },
      });
    }

    if (spec.status === "completed" || spec.status === "noShow") {
      rows.push({
        actorUserId: advisorUserId(spec.advisorId),
        action: `booking.marked.${spec.status}`,
        entityType: "booking",
        entityId: spec.id,
      });
    }

    if (spec.replacesBookingId) {
      rows.push({
        actorUserId: null,
        action: "booking.replaced",
        entityType: "booking",
        entityId: spec.id,
      });
    }
  }

  const firstAdvisor = options.advisors[0];

  if (firstAdvisor) {
    for (const action of ["advisor.disabled", "advisor.enabled"]) {
      rows.push({
        actorUserId: options.adminUserId,
        action,
        entityType: "advisor",
        entityId: String(firstAdvisor.id),
        metadata: { seed: true },
      });
    }
  }

  await insertChunks(rows, (chunk) => options.db.insert(schema.auditLog).values(chunk));

  return rows.length;
}

/**
 * Checks the invariants the app relies on: slot counts, no overlaps per
 * advisor and resolvable foreign keys. Fails the seed instead of leaving
 * inconsistent data behind.
 */
async function verifyBookings(
  options: SeedBookingsOptions,
  specs: BookingSpec[],
): Promise<void> {
  const errors: string[] = [];
  const slotRows = await options.db
    .select({ bookingId: schema.bookingSlot.bookingId })
    .from(schema.bookingSlot)
    .where(inArray(schema.bookingSlot.bookingId, specs.map((spec) => spec.id)));

  const slotsByBooking = new Map<string, number>();

  for (const row of slotRows) {
    slotsByBooking.set(row.bookingId, (slotsByBooking.get(row.bookingId) ?? 0) + 1);
  }

  const categoryIds = new Set(
    [...options.categoryIdsByAdvisorId.values()].flat(),
  );
  const advisorIds = new Set(options.advisors.map((item) => item.id));
  const locationIds = new Set(options.locations.map((item) => item.id));

  for (const spec of specs) {
    const slots = slotsByBooking.get(spec.id) ?? 0;
    const cancelled =
      spec.status === "cancelledByStudent" ||
      spec.status === "cancelledByAdvisor";

    if (cancelled && slots !== 0) {
      errors.push(`${spec.id}: cancelled booking has ${slots} slots`);
    }

    if (
      !cancelled &&
      slots !== spec.durationMinutes / 15
    ) {
      errors.push(
        `${spec.id}: ${spec.status} has ${slots} slots, expected ${
          spec.durationMinutes / 15
        }`,
      );
    }

    if (!advisorIds.has(spec.advisorId)) {
      errors.push(`${spec.id}: advisor ${spec.advisorId} does not exist`);
    }

    if (!locationIds.has(spec.slot.locationId)) {
      errors.push(`${spec.id}: location ${spec.slot.locationId} does not exist`);
    }

    if (!categoryIds.has(spec.categoryId)) {
      errors.push(`${spec.id}: category ${spec.categoryId} does not exist`);
    }
  }

  const byAdvisor = new Map<number, BookingSpec[]>();

  for (const spec of specs) {
    const list = byAdvisor.get(spec.advisorId) ?? [];
    list.push(spec);
    byAdvisor.set(spec.advisorId, list);
  }

  for (const [advisorId, list] of byAdvisor) {
    const sorted = [...list].sort(
      (a, b) => a.slot.startAt.getTime() - b.slot.startAt.getTime(),
    );

    for (let index = 1; index < sorted.length; index += 1) {
      if (overlaps(sorted[index - 1].slot, sorted[index].slot)) {
        errors.push(`${advisorId}: overlapping bookings`);
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Seed invariants failed:\n${errors.join("\n")}`);
  }

  console.info("Seed invariants OK", {
    bookings: specs.length,
    slots: slotRows.length,
  });
}

export async function seedBookings(
  options: SeedBookingsOptions,
): Promise<SeedBookingsResult> {
  const { db, now } = options;
  const random = createRandom(20261213);
  const occupied: Occupied = new Map();
  const extraExceptions: SeedException[] = [];

  await clearSeededBookings(db);

  const deadlineHours = Number(process.env.CANCEL_DEADLINE_HOURS ?? 2) || 2;
  const deadlineMinutes = deadlineHours * 60;
  const today = toOsloDateString(now);
  const tomorrow = toOsloDateString(new Date(now.getTime() + DAY_MS));
  const nowMinute = minutesToDate(now);

  const canEncrypt = Boolean(process.env.TOKEN_ENCRYPTION_KEY);

  function advisorFor(index: number) {
    return options.advisors[index % options.advisors.length];
  }

  function categoriesFor(advisorId: number): number[] {
    return options.categoryIdsByAdvisorId.get(advisorId) ?? [];
  }

  function slotFor(
    plan: Plan,
    index: number,
    duration: Duration,
  ): { advisorId: number; slot: Slot } | null {
    const advisor = advisorFor(index);
    let minTime = addMinutes(now, -56 * 24 * 60);
    let maxTime = addMinutes(now, -1 * 24 * 60);

    if (plan.window === "future") {
      minTime = addMinutes(now, deadlineMinutes + 60);
      maxTime = addMinutes(now, 28 * 24 * 60);
    } else if (plan.window === "tomorrow") {
      minTime = osloDateTimeToUtc(tomorrow, 0);
      maxTime = osloDateTimeToUtc(tomorrow, 23 * 60 + 45);
    } else if (plan.window === "todayLater") {
      minTime = addMinutes(now, deadlineMinutes + 15);
      maxTime = osloDateTimeToUtc(today, 23 * 60 + 45);
    } else if (plan.window === "locked") {
      minTime = addMinutes(now, 10);
      maxTime = addMinutes(now, Math.max(deadlineMinutes - 10, 30));
    }

    let slot = findSlot(
      options,
      occupied,
      { advisorId: advisor.id, minTime, maxTime, durationMinutes: duration },
      random,
    );

    if (!slot && plan.window === "locked") {
      // Evenings have no natural window inside the deadline, so open a short
      // extra window today and book inside it. It is inserted with the seed.
      const startMinute = Math.min(nowMinute + 30, 22 * 60);
      const endMinute = Math.min(startMinute + 120, 23 * 60 + 45);
      const locationId = options.locations[index % options.locations.length].id;

      extraExceptions.push({
        advisorId: advisor.id,
        date: today,
        type: "extra",
        startMinute,
        endMinute,
        locationId,
        note: "Ekstra kveldstid fra seed",
      });
      options.exceptions.push(extraExceptions.at(-1)!);

      slot = findSlot(
        options,
        occupied,
        {
          advisorId: advisor.id,
          minTime: osloDateTimeToUtc(today, startMinute),
          maxTime: osloDateTimeToUtc(today, endMinute),
          durationMinutes: duration,
        },
        random,
      );
    }

    if (!slot && plan.window === "todayLater") {
      slot = findSlot(
        options,
        occupied,
        {
          advisorId: advisor.id,
          minTime: addMinutes(now, deadlineMinutes + 15),
          maxTime: addMinutes(now, 7 * 24 * 60),
          durationMinutes: duration,
        },
        random,
      );
    }

    if (!slot && plan.window === "tomorrow") {
      // A weekend or a day without rules should still give a few near-term
      // bookings, so fall forward to the next three days.
      slot = findSlot(
        options,
        occupied,
        {
          advisorId: advisor.id,
          minTime: osloDateTimeToUtc(tomorrow, 0),
          maxTime: addMinutes(now, 3 * 24 * 60),
          durationMinutes: duration,
        },
        random,
      );
    }

    return slot ? { advisorId: advisor.id, slot } : null;
  }

  const specs: BookingSpec[] = [];
  const plan = buildPlan();
  const usedNames = new Set<string>();
  const windowCounts: Record<string, number> = {};

  for (let index = 0; index < plan.length; index += 1) {
    const item = plan[index];
    const duration = item.duration ?? random.pick(DURATIONS);
    const found = slotFor(item, index, duration);

    if (!found) {
      continue;
    }

    const categories = categoriesFor(found.advisorId);

    if (categories.length === 0) {
      continue;
    }

    let studentName = random.pick(STUDENT_NAMES);

    if (usedNames.size < STUDENT_NAMES.length) {
      while (usedNames.has(studentName)) {
        studentName = random.pick(STUDENT_NAMES);
      }
    }

    usedNames.add(studentName);

    const studentEmail = `${slugify(studentName)}.${index}@${SEED_STUDENT_DOMAIN}`;
    const createdAt = addMinutes(
      found.slot.startAt,
      -random.int(3, 12 * 24) * 60,
    );
    const cancelled = item.status.startsWith("cancelled");
    const sequence = cancelled || item.replace ? random.int(1, 2) : 0;
    const token = generateManageToken();

    windowCounts[item.window] = (windowCounts[item.window] ?? 0) + 1;

    specs.push({
      id: "",
      advisorId: found.advisorId,
      status: item.status,
      slot: found.slot,
      durationMinutes: duration,
      categoryId: random.pick(categories),
      studentName,
      studentEmail,
      reason: random.chance(2 / 3) ? random.pick(REASONS) : null,
      createdAt,
      sequence,
      cancelledAt: cancelled
        ? addMinutes(found.slot.startAt, -random.int(2, 48) * 60)
        : null,
      cancelReason: cancelled && random.chance(0.6) ? random.pick(CANCEL_REASONS) : null,
      reminderSentAt:
        ["completed", "noShow"].includes(item.status) && random.chance(0.7)
          ? addMinutes(found.slot.startAt, -24 * 60)
          : null,
      replacesBookingId: null,
      token,
    });
  }

  // The replacement pairs: the last three cancelled old ones are pointed at by
  // the last three booked ones.
  const oldOnes = specs.filter((spec) => spec.status === "cancelledByStudent").slice(-3);
  const newOnes = specs.filter((spec) => spec.status === "booked").slice(-3);

  oldOnes.forEach((oldSpec, index) => {
    oldSpec.cancelReason = "Endret til ny tid";
    oldSpec.sequence = Math.max(oldSpec.sequence, 1);

    const next = newOnes[index];

    if (next) {
      next.replacesBookingId = oldSpec.token;
    }
  });

  // Insert bookings and their slots. `token` is only used for the links and is
  // replaced by the stored hash below.
  const idByToken = new Map<string, string>();

  for (const spec of specs) {
    const id = randomUUID();
    idByToken.set(spec.token, id);
    spec.id = id;

    await db.insert(schema.booking).values({
      id,
      advisorId: spec.advisorId,
      studentName: spec.studentName,
      studentEmail: spec.studentEmail,
      startAt: spec.slot.startAt,
      endAt: spec.slot.endAt,
      durationMinutes: spec.durationMinutes,
      categoryId: spec.categoryId,
      reason: spec.reason,
      status: spec.status,
      locationId: spec.slot.locationId,
      locationName:
        options.locations.find((item) => item.id === spec.slot.locationId)?.name ??
        "Ukjent sted",
      locationAddress: "Seed-adresse, Hamar",
      manageTokenHash: hashManageToken(spec.token),
      manageTokenEnc: canEncrypt ? encryptToken(spec.token) : null,
      sequence: spec.sequence,
      reminderSentAt: spec.reminderSentAt,
      cancelledAt: spec.cancelledAt,
      cancelReason: spec.cancelReason,
      createdAt: spec.createdAt,
      updatedAt: now,
    });

    if (spec.status !== "cancelledByStudent" && spec.status !== "cancelledByAdvisor") {
      const slots = [];

      for (let minute = 0; minute < spec.durationMinutes; minute += 15) {
        slots.push({
          advisorId: spec.advisorId,
          slotStart: new Date(spec.slot.startAt.getTime() + minute * 60 * 1000),
          bookingId: id,
        });
      }

      await db.insert(schema.bookingSlot).values(slots);
    }
  }

  // Point the new bookings at the old ones by real id.
  for (const spec of specs) {
    if (!spec.replacesBookingId) {
      continue;
    }

    const oldId = idByToken.get(spec.replacesBookingId);
    const newId = idByToken.get(spec.token);

    if (oldId && newId) {
      await db
        .update(schema.booking)
        .set({ replacesBookingId: oldId })
        .where(eq(schema.booking.id, newId));
    }
  }

  const counts: Record<string, number> = {};

  for (const spec of specs) {
    counts[spec.status] = (counts[spec.status] ?? 0) + 1;
  }

  counts.bookings = specs.length;
  counts.outbox = await seedOutbox(options, specs);
  counts.auditLog = await seedAudit(options, specs);
  await verifyBookings(options, specs);

  return {
    counts,
    links: buildLinks(specs, idByToken, now, deadlineMinutes),
    extraExceptions,
  };
}

/** Four working management links, one per interesting state. */
function buildLinks(
  specs: BookingSpec[],
  idByToken: Map<string, string>,
  now: Date,
  deadlineMinutes: number,
): Array<{ label: string; url: string }> {
  const base = process.env.APP_BASE_URL ?? "http://localhost:3000";
  const booked = specs.filter((spec) => spec.status === "booked");
  const soon = deadlineMinutes * 60 * 1000;
  const chosen: Array<{ label: string; spec: BookingSpec | undefined }> = [
    {
      label: "Kommende",
      spec: booked.find(
        (spec) => spec.slot.startAt.getTime() - now.getTime() > soon,
      ),
    },
    {
      label: "Låst (innen avbestillingsfristen)",
      spec: booked.find(
        (spec) => spec.slot.startAt.getTime() - now.getTime() <= soon,
      ),
    },
    {
      label: "Avbestilt",
      spec: specs.find((spec) => spec.status === "cancelledByAdvisor"),
    },
    {
      label: "Endret (ny time)",
      spec: booked.find((spec) => spec.replacesBookingId !== null),
    },
  ];

  return chosen.flatMap(({ label, spec }) =>
    spec && idByToken.has(spec.token)
      ? [{ label, url: `${base}/time/${spec.token}` }]
      : [],
  );
}

/** Neighbour helper used by the invariant check. */
export function overlaps(
  a: { startAt: Date; endAt: Date },
  b: { startAt: Date; endAt: Date },
): boolean {
  return a.startAt < b.endAt && b.startAt < a.endAt;
}
