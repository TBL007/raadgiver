import "server-only";
import { asc, count, eq } from "drizzle-orm";
import {
  resource,
  resourceTopic,
  type ResourceType,
} from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { AdvisorCategoryError } from "@/lib/advisorCategoryService";
import { db } from "@/lib/db";
import { isDuplicateKeyError } from "@/lib/dbErrors";

export type AdminResourceTopic = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  sortOrder: number;
  active: boolean;
  resourceCount: number;
};

export type AdminResource = {
  id: number;
  topicId: number;
  topicName: string;
  title: string;
  description: string;
  url: string;
  provider: string;
  type: ResourceType;
  sortOrder: number;
  active: boolean;
};

export type AdminResourceData = {
  topics: AdminResourceTopic[];
  resources: AdminResource[];
};

/** Every topic and resource, including inactive ones, for the admin area. */
export async function listAdminResourceData(): Promise<AdminResourceData> {
  const [topicRows, resourceRows, counts] = await Promise.all([
    db
      .select({
        id: resourceTopic.id,
        slug: resourceTopic.slug,
        name: resourceTopic.name,
        description: resourceTopic.description,
        sortOrder: resourceTopic.sortOrder,
        active: resourceTopic.active,
      })
      .from(resourceTopic)
      .orderBy(asc(resourceTopic.sortOrder), asc(resourceTopic.name)),
    db
      .select({
        id: resource.id,
        topicId: resource.topicId,
        topicName: resourceTopic.name,
        title: resource.title,
        description: resource.description,
        url: resource.url,
        provider: resource.provider,
        type: resource.type,
        sortOrder: resource.sortOrder,
        active: resource.active,
      })
      .from(resource)
      .innerJoin(resourceTopic, eq(resource.topicId, resourceTopic.id))
      .orderBy(asc(resource.sortOrder), asc(resource.title)),
    db
      .select({ topicId: resource.topicId, value: count() })
      .from(resource)
      .groupBy(resource.topicId),
  ]);

  const countByTopic = new Map(counts.map((row) => [row.topicId, row.value]));

  return {
    topics: topicRows.map((row) => ({
      ...row,
      resourceCount: countByTopic.get(row.id) ?? 0,
    })),
    resources: resourceRows,
  };
}

export type ResourceTopicInput = {
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  active: boolean;
};

export type ResourceInput = {
  topicId: number;
  title: string;
  description: string;
  url: string;
  provider: string;
  type: ResourceType;
  sortOrder: number;
  active: boolean;
};

async function withDuplicateCheck<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AdvisorCategoryError(
        "duplicate",
        "A row with this name or slug already exists.",
      );
    }

    throw error;
  }
}

async function requireTopic(id: number): Promise<void> {
  const rows = await db
    .select({ id: resourceTopic.id })
    .from(resourceTopic)
    .where(eq(resourceTopic.id, id))
    .limit(1);

  if (!rows[0]) {
    throw new AdvisorCategoryError("notFound", "The topic was not found.");
  }
}

export async function createResourceTopic(options: {
  actorUserId: string;
  input: ResourceTopicInput;
}): Promise<void> {
  await withDuplicateCheck(async () => {
    await db.transaction(async (tx) => {
      const [header] = await tx
        .insert(resourceTopic)
        .values(options.input)
        .$returningId();

      await writeAuditLog(
        {
          actorUserId: options.actorUserId,
          action: "resourceTopic.created",
          entityType: "resourceTopic",
          entityId: header?.id ?? 0,
          metadata: { slug: options.input.slug },
        },
        tx,
      );
    });
  });
}

export async function updateResourceTopic(options: {
  actorUserId: string;
  id: number;
  input: ResourceTopicInput;
}): Promise<void> {
  await withDuplicateCheck(async () => {
    await db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: resourceTopic.id })
        .from(resourceTopic)
        .where(eq(resourceTopic.id, options.id))
        .for("update")
        .limit(1);

      if (!rows[0]) {
        throw new AdvisorCategoryError("notFound", "The topic was not found.");
      }

      await tx
        .update(resourceTopic)
        .set(options.input)
        .where(eq(resourceTopic.id, options.id));

      await writeAuditLog(
        {
          actorUserId: options.actorUserId,
          action: options.input.active
            ? "resourceTopic.updated"
            : "resourceTopic.deactivated",
          entityType: "resourceTopic",
          entityId: options.id,
        },
        tx,
      );
    });
  });
}

/** Deletes a topic only when it has no resources. */
export async function deleteResourceTopic(options: {
  actorUserId: string;
  id: number;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: resourceTopic.id })
      .from(resourceTopic)
      .where(eq(resourceTopic.id, options.id))
      .for("update")
      .limit(1);

    if (!rows[0]) {
      throw new AdvisorCategoryError("notFound", "The topic was not found.");
    }

    const [used] = await tx
      .select({ value: count() })
      .from(resource)
      .where(eq(resource.topicId, options.id));

    if ((used?.value ?? 0) > 0) {
      throw new AdvisorCategoryError(
        "invalidSelection",
        "A topic with resources cannot be deleted.",
      );
    }

    await tx.delete(resourceTopic).where(eq(resourceTopic.id, options.id));

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "resourceTopic.deleted",
        entityType: "resourceTopic",
        entityId: options.id,
      },
      tx,
    );
  });
}

export async function createResource(options: {
  actorUserId: string;
  input: ResourceInput;
}): Promise<void> {
  await requireTopic(options.input.topicId);

  await db.transaction(async (tx) => {
    const [header] = await tx.insert(resource).values(options.input).$returningId();

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "resource.created",
        entityType: "resource",
        entityId: header?.id ?? 0,
      },
      tx,
    );
  });
}

export async function updateResource(options: {
  actorUserId: string;
  id: number;
  input: ResourceInput;
}): Promise<void> {
  await requireTopic(options.input.topicId);

  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: resource.id })
      .from(resource)
      .where(eq(resource.id, options.id))
      .for("update")
      .limit(1);

    if (!rows[0]) {
      throw new AdvisorCategoryError("notFound", "The resource was not found.");
    }

    await tx.update(resource).set(options.input).where(eq(resource.id, options.id));

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: options.input.active
          ? "resource.updated"
          : "resource.deactivated",
        entityType: "resource",
        entityId: options.id,
      },
      tx,
    );
  });
}

export async function deleteResource(options: {
  actorUserId: string;
  id: number;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: resource.id })
      .from(resource)
      .where(eq(resource.id, options.id))
      .for("update")
      .limit(1);

    if (!rows[0]) {
      throw new AdvisorCategoryError("notFound", "The resource was not found.");
    }

    await tx.delete(resource).where(eq(resource.id, options.id));

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "resource.deleted",
        entityType: "resource",
        entityId: options.id,
      },
      tx,
    );
  });
}
