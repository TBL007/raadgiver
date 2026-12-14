export type ResourceType = "guide" | "service" | "video" | "tool";

export type ResourceRecord = {
  id: number;
  title: string;
  description: string;
  url: string;
  provider: string;
  type: ResourceType;
  topicSlug: string;
  topicName: string;
  sortOrder: number;
};

export type ResourceQuery = {
  q?: string;
  topic?: string;
};

/** A topic used by the filter buttons on /ressurser. */
export type ResourceTopicSummary = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
};

/** Lowercases and folds Norwegian characters so search matches what users type. */
export function normalizeSearchText(value: string): string {
  return value
    .toLocaleLowerCase("nb-NO")
    .replaceAll("æ", "ae")
    .replaceAll("ø", "o")
    .replaceAll("å", "a")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function filterResources(
  resources: ResourceRecord[],
  query: ResourceQuery,
): ResourceRecord[] {
  const search = normalizeSearchText(query.q ?? "");
  const topic = query.topic?.trim() ?? "";

  return resources.filter((resource) => {
    if (topic && resource.topicSlug !== topic) {
      return false;
    }

    if (!search) {
      return true;
    }

    const haystack = normalizeSearchText(
      [
        resource.title,
        resource.description,
        resource.provider,
        resource.topicName,
      ].join(" "),
    );

    return haystack.includes(search);
  });
}
