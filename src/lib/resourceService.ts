import "server-only";
import { asc, eq } from "drizzle-orm";
import { resource, resourceTopic } from "@/db/schema";
import { db } from "@/lib/db";
import type { ResourceRecord } from "@/lib/resources";

export type ResourceTopicSummary = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
};

export async function getResourceTopics(): Promise<ResourceTopicSummary[]> {
  return db
    .select({
      id: resourceTopic.id,
      slug: resourceTopic.slug,
      name: resourceTopic.name,
      description: resourceTopic.description,
    })
    .from(resourceTopic)
    .where(eq(resourceTopic.active, true))
    .orderBy(asc(resourceTopic.sortOrder), asc(resourceTopic.name));
}

export async function getActiveResources(): Promise<ResourceRecord[]> {
  const rows = await db
    .select({
      id: resource.id,
      title: resource.title,
      description: resource.description,
      url: resource.url,
      provider: resource.provider,
      type: resource.type,
      topicSlug: resourceTopic.slug,
      topicName: resourceTopic.name,
      sortOrder: resource.sortOrder,
    })
    .from(resource)
    .innerJoin(resourceTopic, eq(resource.topicId, resourceTopic.id))
    .where(eq(resource.active, true))
    .orderBy(
      asc(resourceTopic.sortOrder),
      asc(resource.sortOrder),
      asc(resource.title),
    );

  return rows;
}
