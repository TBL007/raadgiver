import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, gt, lt } from "drizzle-orm";
import { advisor, booking, user } from "@/db/schema";
import { cancelBookingsInTransaction } from "@/lib/advisorBookingService";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { isDuplicateKeyError } from "@/lib/dbErrors";

export type AdminAdvisorErrorCode =
  | "notFound"
  | "duplicateEmail"
  | "selfAction"
  | "lastAdmin"
  | "noNeighbour";

export class AdminAdvisorError extends Error {
  code: AdminAdvisorErrorCode;

  constructor(code: AdminAdvisorErrorCode, message: string) {
    super(message);
    this.name = "AdminAdvisorError";
    this.code = code;
  }
}

export type AdminAdvisorRecord = {
  id: number;
  userId: string;
  email: string;
  name: string;
  displayName: string | null;
  title: string;
  description: string | null;
  phone: string | null;
  publicEmail: string | null;
  photoUrl: string | null;
  sortOrder: number;
  active: boolean;
  disabledAt: string | null;
  upcomingBookings: number;
};

const listColumns = {
  id: advisor.id,
  userId: advisor.userId,
  email: user.email,
  name: user.name,
  displayName: advisor.displayName,
  title: advisor.title,
  description: advisor.description,
  phone: advisor.phone,
  publicEmail: advisor.publicEmail,
  photoUrl: advisor.photoUrl,
  sortOrder: advisor.sortOrder,
  active: advisor.active,
  disabledAt: advisor.disabledAt,
} as const;

/** Every advisor, active or not, with the number of future booked times. */
export async function listAdminAdvisors(
  now: Date = new Date(),
): Promise<AdminAdvisorRecord[]> {
  const [rows, upcoming] = await Promise.all([
    db
      .select(listColumns)
      .from(advisor)
      .innerJoin(user, eq(advisor.userId, user.id))
      .orderBy(asc(advisor.sortOrder), asc(advisor.id)),
    db
      .select({ advisorId: booking.advisorId, value: count() })
      .from(booking)
      .where(and(eq(booking.status, "booked"), gt(booking.startAt, now)))
      .groupBy(booking.advisorId),
  ]);

  const upcomingById = new Map(upcoming.map((row) => [row.advisorId, row.value]));

  return rows.map((row) => ({
    ...row,
    disabledAt: row.disabledAt ? row.disabledAt.toISOString() : null,
    upcomingBookings: upcomingById.get(row.id) ?? 0,
  }));
}

async function assertEmailFree(email: string, ignoreUserId?: string): Promise<void> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);

  if (rows[0] && rows[0].id !== ignoreUserId) {
    throw new AdminAdvisorError(
      "duplicateEmail",
      "The email already belongs to an account.",
    );
  }
}

async function loadAdvisor(id: number) {
  const rows = await db
    .select({ id: advisor.id, userId: advisor.userId })
    .from(advisor)
    .where(eq(advisor.id, id))
    .limit(1);

  const row = rows[0];

  if (!row) {
    throw new AdminAdvisorError("notFound", "The advisor was not found.");
  }

  return row;
}

async function record(id: number): Promise<AdminAdvisorRecord> {
  const list = await listAdminAdvisors();
  const found = list.find((item) => item.id === id);

  if (!found) {
    throw new AdminAdvisorError("notFound", "The advisor was not found.");
  }

  return found;
}

export type AdvisorCreateInput = {
  email: string;
  name: string;
  displayName?: string | null;
  title?: string;
  description?: string | null;
  phone?: string | null;
  publicEmail?: string | null;
  photoUrl?: string | null;
  sortOrder?: number;
};

/**
 * Creates the login user and the advisor profile together. The user starts
 * verified because an admin vouches for the address; there is no public sign up.
 */
export async function createAdminAdvisor(options: {
  actorUserId: string;
  input: AdvisorCreateInput;
}): Promise<AdminAdvisorRecord> {
  await assertEmailFree(options.input.email);

  const userId = randomUUID();

  const id = await db.transaction(async (tx) => {
    await tx.insert(user).values({
      id: userId,
      name: options.input.name,
      email: options.input.email,
      emailVerified: true,
      role: "advisor",
    });

    const [header] = await tx
      .insert(advisor)
      .values({
        userId,
        title: options.input.title ?? "Rådgiver",
        displayName: options.input.displayName ?? null,
        description: options.input.description ?? null,
        phone: options.input.phone ?? null,
        publicEmail: options.input.publicEmail ?? null,
        photoUrl: options.input.photoUrl ?? null,
        sortOrder: options.input.sortOrder ?? 0,
        active: true,
      })
      .$returningId();

    const advisorId = header?.id;

    if (!advisorId) {
      throw new AdminAdvisorError("notFound", "The advisor was not created.");
    }

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "advisor.created",
        entityType: "advisor",
        entityId: advisorId,
      },
      tx,
    );

    return advisorId;
  });

  return record(id);
}

export type AdvisorUpdateInput = {
  name: string;
  displayName?: string | null;
  title?: string;
  description?: string | null;
  phone?: string | null;
  publicEmail?: string | null;
  photoUrl?: string | null;
  sortOrder?: number;
};

/** Edits the profile and the account name. The login email is separate. */
export async function updateAdminAdvisor(options: {
  actorUserId: string;
  id: number;
  input: AdvisorUpdateInput;
}): Promise<AdminAdvisorRecord> {
  const target = await loadAdvisor(options.id);

  await db.transaction(async (tx) => {
    await tx.update(user).set({ name: options.input.name }).where(eq(user.id, target.userId));

    await tx
      .update(advisor)
      .set({
        displayName: options.input.displayName ?? null,
        title: options.input.title ?? "Rådgiver",
        description: options.input.description ?? null,
        phone: options.input.phone ?? null,
        publicEmail: options.input.publicEmail ?? null,
        photoUrl: options.input.photoUrl ?? null,
        ...(options.input.sortOrder !== undefined
          ? { sortOrder: options.input.sortOrder }
          : {}),
      })
      .where(eq(advisor.id, options.id));

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "advisor.updated",
        entityType: "advisor",
        entityId: options.id,
      },
      tx,
    );
  });

  return record(options.id);
}

/** Changes the login email. Kept separate from the profile edit. */
export async function changeAdvisorEmail(options: {
  actorUserId: string;
  id: number;
  email: string;
}): Promise<AdminAdvisorRecord> {
  const target = await loadAdvisor(options.id);
  await assertEmailFree(options.email, target.userId);

  try {
    await db.transaction(async (tx) => {
      await tx.update(user).set({ email: options.email }).where(eq(user.id, target.userId));

      await writeAuditLog(
        {
          actorUserId: options.actorUserId,
          action: "advisor.emailChanged",
          entityType: "advisor",
          entityId: options.id,
        },
        tx,
      );
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AdminAdvisorError(
        "duplicateEmail",
        "The email already belongs to an account.",
      );
    }

    throw error;
  }

  return record(options.id);
}

export type AdvisorDisableResult =
  | { disabled: true; cancelledBookings: number }
  | { disabled: false; upcomingBookings: number };

/**
 * Disables or enables an advisor. Disabling keeps every row and only stops new
 * bookings and login. If future bookings exist, the first call reports them and
 * the admin chooses "keep" or "cancel".
 */
export async function setAdminAdvisorActive(options: {
  actorUserId: string;
  id: number;
  active: boolean;
  affectedAction?: "keep" | "cancel";
  now?: Date;
}): Promise<AdvisorDisableResult> {
  const now = options.now ?? new Date();
  const target = await loadAdvisor(options.id);

  if (!options.active && target.userId === options.actorUserId) {
    throw new AdminAdvisorError(
      "selfAction",
      "An admin cannot disable their own account.",
    );
  }

  if (!options.active) {
    const targetIsAdmin = await db
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.id, target.userId), eq(user.role, "admin")))
      .limit(1);

    if (targetIsAdmin[0]) {
      const remaining = await db
        .select({ value: count() })
        .from(user)
        .where(eq(user.role, "admin"));

      if ((remaining[0]?.value ?? 0) <= 1) {
        throw new AdminAdvisorError(
          "lastAdmin",
          "At least one admin must remain.",
        );
      }
    }
  }

  const future = await db
    .select({ id: booking.id })
    .from(booking)
    .where(
      and(
        eq(booking.advisorId, options.id),
        eq(booking.status, "booked"),
        gt(booking.startAt, now),
      ),
    )
    .orderBy(asc(booking.startAt));

  if (
    !options.active &&
    future.length > 0 &&
    !options.affectedAction
  ) {
    return { disabled: false, upcomingBookings: future.length };
  }

  let cancelledBookings = 0;

  await db.transaction(async (tx) => {
    await tx
      .update(advisor)
      .set({ active: options.active, disabledAt: options.active ? null : now })
      .where(eq(advisor.id, options.id));

    if (!options.active && options.affectedAction === "cancel" && future.length > 0) {
      cancelledBookings = await cancelBookingsInTransaction(tx, {
        advisorId: options.id,
        bookingIds: future.map((row) => row.id),
        actorUserId: options.actorUserId,
        reason: "Rådgiveren er deaktivert",
        now,
      });
    }

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: options.active ? "advisor.enabled" : "advisor.disabled",
        entityType: "advisor",
        entityId: options.id,
        metadata: {
          cancelledBookings,
          keptBookings: options.affectedAction === "cancel" ? 0 : future.length,
        },
      },
      tx,
    );
  });

  return { disabled: true, cancelledBookings };
}

/** Swaps the sort order with the neighbour above or below. */
export async function moveAdminAdvisor(options: {
  actorUserId: string;
  id: number;
  direction: "up" | "down";
}): Promise<AdminAdvisorRecord> {
  const rows = await db
    .select({ id: advisor.id, sortOrder: advisor.sortOrder })
    .from(advisor)
    .where(eq(advisor.id, options.id))
    .limit(1);

  const mine = rows[0];

  if (!mine) {
    throw new AdminAdvisorError("notFound", "The advisor was not found.");
  }

  const neighbourRows = await db
    .select({ id: advisor.id, sortOrder: advisor.sortOrder })
    .from(advisor)
    .where(
      options.direction === "up"
        ? lt(advisor.sortOrder, mine.sortOrder)
        : gt(advisor.sortOrder, mine.sortOrder),
    )
    .orderBy(
      options.direction === "up"
        ? desc(advisor.sortOrder)
        : asc(advisor.sortOrder),
    )
    .limit(1);

  const neighbour = neighbourRows[0];

  if (!neighbour) {
    throw new AdminAdvisorError("noNeighbour", "There is no neighbour.");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(advisor)
      .set({ sortOrder: neighbour.sortOrder })
      .where(eq(advisor.id, options.id));
    await tx
      .update(advisor)
      .set({ sortOrder: mine.sortOrder })
      .where(eq(advisor.id, neighbour.id));

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "advisor.reordered",
        entityType: "advisor",
        entityId: options.id,
        metadata: { direction: options.direction },
      },
      tx,
    );
  });

  return record(options.id);
}
