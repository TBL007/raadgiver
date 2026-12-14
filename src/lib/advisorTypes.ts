export type AdvisorCategorySummary = {
  id: number;
  name: string;
};

export type PublicAdvisor = {
  id: number;
  name: string;
  title: string;
  description: string | null;
  phone: string | null;
  publicEmail: string | null;
  photoUrl: string | null;
  categories: AdvisorCategorySummary[];
};
