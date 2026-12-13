import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { advisorCategory, category } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { isDuplicateKeyError } from "@/lib/dbErrors";

export type AdvisorCategoryOption = {
  id: number;
  name: string;
  description: string | null;
  selected: boolean;
};

export type AdvisorCategoryErrorCode =
  | "notFound"
  | "invalidSelection"
  | "duplicate";

export class AdvisorCategoryError extends Error {
  code: AdvisorCategoryErrorCode;

  constructor(code: AdvisorCategoryErrorCode, message: string) {
    super(message);
    this.name = "AdvisorCategoryError";
    this.code = code;
  }
}

const optionColumns = {
  id: category.id,
  name: category.name,
  description: category.description,
} as const;

/**
 * Every active category with a flag for the ones the advisor offers. Inactive
 * categories are left out because students can no longer choose them.
 */
export async function listAdvisorCategoryOptions(
  advisorId: number,
): Promise<AdvisorCategoryOption[]> {
  const [categories, links] = await Promise.all([
    db
      .select(optionColumns)
      .from(category)
      .where(eq(category.active, true))
      .orderBy(asc(category.sortOrder), asc(category.name)),
    db
      .select({ categoryId: advisorCategory.categoryId })
      .from(advisorCategory)
      .where(eq(advisorCategory.advisorId, advisorId)),
  ]);

  const selected = new Set(links.map((link) => link.categoryId));

  return categories.map((item) => ({
    ...item,
    selected: selected.has(item.id),
  }));
}

/**
 * Replaces the advisor's category selection. At least one category is
 * required, and every id must be an active category. The whole set is written
 * in one transaction so a failed request never leaves a partial selection.
 */
export async function setAdvisorCategories(options: {
  advisorId: number;
  actorUserId: string;
  categoryIds: number[];
}): Promise<AdvisorCategoryOption[]> {
  const uniqueIds = [...new Set(options.categoryIds)];

  if (uniqueIds.length === 0) {
    throw new AdvisorCategoryError(
      "invalidSelection",
      "At least one category is required.",
    );
  }

  const available = await db
    .select({ id: category.id })
    .from(category)
    .where(and(inArray(category.id, uniqueIds), eq(category.active, true)));

  if (available.length !== uniqueIds.length) {
    throw new AdvisorCategoryError(
      "invalidSelection",
      "Every category must exist and be active.",
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(advisorCategory)
      .where(eq(advisorCategory.advisorId, options.advisorId));

    await tx.insert(advisorCategory).values(
      uniqueIds.map((categoryId) => ({
        advisorId: options.advisorId,
        categoryId,
      })),
    );

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "advisorCategory.updated",
        entityType: "advisor",
        entityId: options.advisorId,
        metadata: { categoryIds: uniqueIds },
      },
      tx,
    );
  });

  return listAdvisorCategoryOptions(options.advisorId);
}

/**
 * Adds a category to the shared list and selects it for the advisor who
 * created it. Editing or deactivating a shared category stays an admin task,
 * so the name is the only thing an advisor controls here.
 */
export async function createCategory(options: {
  advisorId: number;
  actorUserId: string;
  name: string;
  description: string | null;
}): Promise<AdvisorCategoryOption> {
  try {
    return await db.transaction(async (tx) => {
      const [header] = await tx
        .insert(category)
        .values({
          name: options.name,
          description: options.description,
        })
        .$returningId();

      const id = header?.id;

      if (!id) {
        throw new AdvisorCategoryError(
          "notFound",
          "The category was not created.",
        );
      }

      await tx.insert(advisorCategory).values({
        advisorId: options.advisorId,
        categoryId: id,
      });

      await writeAuditLog(
        {
          actorUserId: options.actorUserId,
          action: "category.created",
          entityType: "category",
          entityId: id,
          metadata: { name: options.name },
        },
        tx,
      );

      return {
        id,
        name: options.name,
        description: options.description,
        selected: true,
      };
    });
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
