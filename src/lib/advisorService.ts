import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  advisor,
  advisorCategory,
  category,
  user,
} from "@/db/schema";
import { db } from "@/lib/db";
import type {
  AdvisorCategorySummary,
  PublicAdvisor,
} from "@/lib/advisorTypes";

async function attachCategories(
  advisors: Omit<PublicAdvisor, "categories">[],
): Promise<PublicAdvisor[]> {
  if (advisors.length === 0) {
    return [];
  }

  const links = await db
    .select({
      advisorId: advisorCategory.advisorId,
      categoryId: category.id,
      categoryName: category.name,
    })
    .from(advisorCategory)
    .innerJoin(category, eq(advisorCategory.categoryId, category.id))
    .where(
      and(
        inArray(
          advisorCategory.advisorId,
          advisors.map((item) => item.id),
        ),
        eq(category.active, true),
      ),
    )
    .orderBy(asc(category.sortOrder), asc(category.name));

  const byAdvisor = new Map<number, AdvisorCategorySummary[]>();

  for (const link of links) {
    const list = byAdvisor.get(link.advisorId) ?? [];
    list.push({ id: link.categoryId, name: link.categoryName });
    byAdvisor.set(link.advisorId, list);
  }

  return advisors.map((item) => ({
    ...item,
    categories: byAdvisor.get(item.id) ?? [],
  }));
}

/** Active advisors shown on the front page and in the booking form. */
export async function getPublicAdvisors(): Promise<PublicAdvisor[]> {
  const rows = await db
    .select({
      id: advisor.id,
      name: sql<string>`coalesce(${advisor.displayName}, ${user.name})`,
      title: advisor.title,
      description: advisor.description,
      phone: advisor.phone,
      publicEmail: advisor.publicEmail,
      photoUrl: advisor.photoUrl,
    })
    .from(advisor)
    .innerJoin(user, eq(advisor.userId, user.id))
    .where(eq(advisor.active, true))
    .orderBy(asc(advisor.sortOrder), asc(advisor.id));

  return attachCategories(rows);
}

export async function getPublicAdvisorById(
  advisorId: number,
): Promise<PublicAdvisor | null> {
  const rows = await db
    .select({
      id: advisor.id,
      name: sql<string>`coalesce(${advisor.displayName}, ${user.name})`,
      title: advisor.title,
      description: advisor.description,
      phone: advisor.phone,
      publicEmail: advisor.publicEmail,
      photoUrl: advisor.photoUrl,
    })
    .from(advisor)
    .innerJoin(user, eq(advisor.userId, user.id))
    .where(and(eq(advisor.id, advisorId), eq(advisor.active, true)))
    .limit(1);

  if (rows.length === 0) {
    return null;
  }

  const [withCategories] = await attachCategories(rows);

  return withCategories ?? null;
}

export async function getAdvisorCategories(
  advisorId: number,
): Promise<AdvisorCategorySummary[]> {
  const rows = await db
    .select({ id: category.id, name: category.name })
    .from(advisorCategory)
    .innerJoin(category, eq(advisorCategory.categoryId, category.id))
    .where(
      and(
        eq(advisorCategory.advisorId, advisorId),
        eq(category.active, true),
      ),
    )
    .orderBy(asc(category.sortOrder), asc(category.name));

  return rows;
}

/**
 * Checks that an active advisor offers an active category. Availability and
 * booking requests are validated against this instead of trusting the client.
 */
export async function getAdvisorCategory(
  advisorId: number,
  categoryId: number,
): Promise<AdvisorCategorySummary | null> {
  const rows = await db
    .select({ id: category.id, name: category.name })
    .from(advisorCategory)
    .innerJoin(category, eq(advisorCategory.categoryId, category.id))
    .innerJoin(advisor, eq(advisorCategory.advisorId, advisor.id))
    .where(
      and(
        eq(advisorCategory.advisorId, advisorId),
        eq(advisorCategory.categoryId, categoryId),
        eq(category.active, true),
        eq(advisor.active, true),
      ),
    )
    .limit(1);

  return rows[0] ?? null;
}
