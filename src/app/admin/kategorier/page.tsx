import type { Metadata } from "next";
import { CategoryAdmin } from "@/components/CategoryAdmin";
import { listAdminCategories } from "@/lib/adminCategoryService";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Kategorier",
};

export default async function AdminCategoriesPage() {
  await requireRole("admin");
  const categories = await listAdminCategories();

  return <CategoryAdmin initialCategories={categories} />;
}
