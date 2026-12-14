import type { Metadata } from "next";
import { AdvisorAdmin } from "@/components/AdvisorAdmin";
import { listAdminAdvisors } from "@/lib/adminAdvisorService";
import { requireRole } from "@/lib/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Rådgivere",
};

export default async function AdminAdvisorsPage() {
  await requireRole("admin");
  const advisors = await listAdminAdvisors();

  return <AdvisorAdmin initialAdvisors={advisors} />;
}
