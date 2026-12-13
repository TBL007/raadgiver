import "server-only";
import { asc, count, eq } from "drizzle-orm";
import { advisorCategory, booking, category } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { AdvisorCategoryError } from "@/lib/advisorCategoryService";
import { db } from "@/lib/db";
import { isDuplicateKeyError } from "@/lib/dbErrors";

export type AdminCategoryRecord = {
  id: number;
  name: string;
  description: string | null;
  sortOrder: number;
  active: boolean;
  advisorCount: number;
  bookingCount: number;
};

/** Every category with how many advisors and bookings use it. */
export async function listAdminCategories(): Promise<AdminCategoryRecord[]> {
  const [rows, advisorCounts, bookingCounts] = await Promise.all([
    db
      .select({
        id: category.id,
        name: category.name,
        description: category.description,
        sortOrder: category.sortOrder,
        active: category.active,
      })
      .from(category)
      .orderBy(asc(category.sortOrder), asc(category.name)),
    db
      .select({ categoryId: advisorCategory.categoryId, value: count() })
      .from(advisorCategory)
      .groupBy(advisorCategory.categoryId),
    db
      .select({ categoryId: booking.categoryId, value: count() })
      .from(booking)
      .groupBy(booking.categoryId),
  ]);

  const advisors = new Map(advisorCounts.map((row) => [row.categoryId, row.value]));
  const bookings = new Map(bookingCounts.map((row) => [row.categoryId, row.value]));

  return rows.map((row) => ({
    ...row,
    advisorCount: advisors.get(row.id) ?? 0,
    bookingCount: bookings.get(row.id) ?? 0,
  }));
}

export type CategoryWriteInput = {
  name: string;
  description: string | null;
  sortOrder: number;
  active: boolean;
};

/** Creates a shared category from the admin area. */
export async function createAdminCategory(options: {
  actorUserId: string;
  input: CategoryWriteInput;
}): Promise<AdminCategoryRecord> {
  try {
    const id = await db.transaction(async (tx) => {
      const [header] = await tx.insert(category).values(options.input).$returningId();
      const categoryId = header?.id;

      if (!categoryId) {
        throw new AdvisorCategoryError("notFound", "The category was not created.");
      }

      await writeAuditLog(
        {
          actorUserId: options.actorUserId,
          action: "category.created",
          entityType: "category",
          entityId: categoryId,
          metadata: { name: options.input.name },
        },
        tx,
      );

      return categoryId;
    });

    const list = await listAdminCategories();
    const saved = list.find((item) => item.id === id);

    if (!saved) {
      throw new AdvisorCategoryError("notFound", "The category was not found.");
    }

    return saved;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AdvisorCategoryError(
        "duplicate",
        "A category with this name already exists.",
      );
    }

    throw error;
  }
}

/** Edits name, description, order and active. Deactivation keeps old bookings. */
export async function updateAdminCategory(options: {
  actorUserId: string;
  id: number;
  input: CategoryWriteInput;
}): Promise<AdminCategoryRecord> {
  try {
    await db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: category.id })
        .from(category)
        .where(eq(category.id, options.id))
        .for("update")
        .limit(1);

      if (!rows[0]) {
        throw new AdvisorCategoryError("notFound", "The category was not found.");
      }

      await tx.update(category).set(options.input).where(eq(category.id, options.id));

      await writeAuditLog(
        {
          actorUserId: options.actorUserId,
          action: options.input.active
            ? "category.updated"
            : "category.deactivated",
          entityType: "category",
          entityId: options.id,
          metadata: { name: options.input.name },
        },
        tx,
      );
    });

    const list = await listAdminCategories();
    const saved = list.find((item) => item.id === options.id);

    if (!saved) {
      throw new AdvisorCategoryError("notFound", "The category was not found.");
    }

    return saved;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AdvisorCategoryError(
        "duplicate",
        "A category with this name already exists.",
      );
    }

    throw error;
  }
}

/** Deletes a category only when no advisor or booking ever used it. */
export async function deleteAdminCategory(options: {
  actorUserId: string;
  id: number;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const [usage] = await tx
      .select({ id: category.id })
      .from(category)
      .where(eq(category.id, options.id))
      .for("update")
      .limit(1);

    if (!usage) {
      throw new AdvisorCategoryError("notFound", "The category was not found.");
    }

    const [advisorLinks, bookings] = await Promise.all([
      tx
        .select({ value: count() })
        .from(advisorCategory)
        .where(eq(advisorCategory.categoryId, options.id)),
      tx
        .select({ value: count() })
        .from(booking)
        .where(eq(booking.categoryId, options.id)),
    ]);

    if ((advisorLinks[0]?.value ?? 0) > 0 || (bookings[0]?.value ?? 0) > 0) {
      throw new AdvisorCategoryError(
        "invalidSelection",
        "A used category cannot be deleted. Deactivate it instead.",
      );
    }

    await tx.delete(category).where(eq(category.id, options.id));

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "category.deleted",
        entityType: "category",
        entityId: options.id,
      },
      tx,
    );
  });
}
