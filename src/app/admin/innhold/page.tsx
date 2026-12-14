import type { Metadata } from "next";
import { ContentAdmin } from "@/components/ContentAdmin";
import { getSiteContent } from "@/lib/siteContentService";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Innhold",
};

export default async function AdminContentPage() {
  await requireRole("admin");
  const values = await getSiteContent();

  return <ContentAdmin initialValues={values} />;
}
