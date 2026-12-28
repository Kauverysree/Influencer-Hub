/* Test logins that come with the sample data. "Remove sample data" deletes them. */
export const SAMPLE_LOGINS = [
  { who: "Super admin", email: "superadmin@example.com", password: "Super@2026" },
  { who: "Admin", email: "admin@example.com", password: "Admin@2026" },
  { who: "Influencer", email: "influencer@example.com", password: "Influencer@2026" },
  { who: "Brand", email: "brand@example.com", password: "Brand@2026" },
] as const;
export type SampleLogin = { who: string; email: string; password: string };
