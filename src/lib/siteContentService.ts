import "server-only";
import { inArray } from "drizzle-orm";
import { auditLog, siteContent } from "@/db/schema";
import { db } from "@/lib/db";
import {
  SITE_CONTENT_DEFINITIONS,
  defaultSiteContent,
  siteContentDefinitionsByKey,
  type SiteContentKey,
  type SiteContentValues,
} from "@/lib/siteContent";

/** Stored values with defaults filled in for empty or missing rows. */
export async function getSiteContent(): Promise<SiteContentValues> {
  const rows = await db
    .select({ contentKey: siteContent.contentKey, value: siteContent.value })
    .from(siteContent)
    .where(
      inArray(
        siteContent.contentKey,
        SITE_CONTENT_DEFINITIONS.map((item) => item.key),
      ),
    );

  const values = defaultSiteContent();

  for (const row of rows) {
    const definition = siteContentDefinitionsByKey.get(
      row.contentKey as SiteContentKey,
    );

    if (definition && row.value.trim()) {
      values[definition.key] = row.value;
    }
  }

  return values;
}

/**
 * Saves the front page texts. An empty value removes the row, which restores
 * the built-in default. One transaction, so a half-saved page cannot happen.
 */
export async function saveSiteContent(options: {
  actorUserId: string;
  values: SiteContentValues;
}): Promise<void> {
  await db.transaction(async (tx) => {
    for (const definition of SITE_CONTENT_DEFINITIONS) {
      const value = options.values[definition.key].trim();

      if (!value) {
        await tx
          .delete(siteContent)
          .where(inArray(siteContent.contentKey, [definition.key]));
        continue;
      }

      await tx
        .insert(siteContent)
        .values({
          contentKey: definition.key,
          value,
          updatedByUserId: options.actorUserId,
        })
        .onDuplicateKeyUpdate({
          set: { value, updatedByUserId: options.actorUserId },
        });
    }

    await tx.insert(auditLog).values({
      actorUserId: options.actorUserId,
      action: "siteContent.updated",
      entityType: "siteContent",
      entityId: "front-page",
    });
  });
}
