import type { Metadata } from "next";
import { AdvisorCategories } from "@/components/AdvisorCategories";
import { listAdvisorCategoryOptions } from "@/lib/advisorCategoryService";
import { requireAdvisor } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Kategorier",
};

export default async function AdvisorCategoriesPage() {
  const session = await requireAdvisor();
  const categories = await listAdvisorCategoryOptions(session.advisor.id);

  return <AdvisorCategories initialCategories={categories} />;
}
