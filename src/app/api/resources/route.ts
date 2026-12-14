import { connection } from "next/server";
import { z } from "zod";
import {
  getActiveResources,
  getResourceTopics,
} from "@/lib/resourceService";
import { filterResources } from "@/lib/resources";

const headers = { "Cache-Control": "no-store" };
const querySchema = z.object({
  q: z.string().trim().max(120).optional(),
  topic: z.string().trim().max(80).optional(),
});

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    q: url.searchParams.get("q") ?? undefined,
    topic: url.searchParams.get("topic") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json(
      { error: "invalidQuery" },
      { status: 400, headers },
    );
  }

  const [topics, resources] = await Promise.all([
    getResourceTopics(),
    getActiveResources(),
  ]);
  const matches = filterResources(resources, parsed.data);

  return Response.json(
    {
      topics,
      resources: matches,
      count: matches.length,
    },
    { headers },
  );
}
