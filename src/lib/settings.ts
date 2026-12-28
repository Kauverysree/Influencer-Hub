import { cache } from "react";
import { and, eq } from "drizzle-orm";
import { db, ensureReady, schema } from "@/db";
import { cached } from "./cache";
import { SETTINGS } from "./config";

export type AppSettings = {
  brand: { name: string; logo: string | null; primary: string; accent: string };
  website: {
    brandLine: string;
    creatorLine: string;
    intro: string;
    about: string;
    steps: string[];
    whyBrands: string[];
    whyCreators: string[];
    aboutTitle: string;
    aboutText: string;
    aboutPoints: string[];
    closing: string;
    budgets: string[];
  } & Record<"picHero1" | "picHero2" | "picHero3" | "picHero4" | "picBrands" | "picCreators" | "picTeam" | "picLife", string | null> &
    Record<
      | "showBrands"
      | "showFeatured"
      | "showWork"
      | "showHow"
      | "showWhy"
      | "showAbout"
      | "showFollowers"
      | "showEngagement"
      | "showCity"
      | "showLanguages"
      | "showHandles",
      boolean
    >;
  contact: { phone: string; whatsapp: string; email: string; instagram: string; address: string };
  money: { commissionPercent: number; paymentDays: number; payoutDays: number };
  influencerLogin: Record<"canJoin" | "canEditProfile" | "canAddWork" | "checkWork" | "canAnswer" | "seeMoney", boolean>;
  brandLogin: Record<"canJoin" | "canRequest" | "canApprove" | "seeMoney", boolean>;
  modules: Record<"website" | "influencerLogin" | "brandLogin" | "requests" | "shortlists" | "deals" | "reports" | "templates", boolean>;
};
export const getSettings = cache(async (): Promise<AppSettings> => {
  const saved = await cached(
    "settings",
    async () => {
      await ensureReady();
      return Object.fromEntries((await db.select().from(schema.settings)).map((r) => [r.key, r.value]));
    },
    true,
  );
  return Object.fromEntries(SETTINGS.map((g) => [g.key, { ...g.defaults, ...(saved[g.key] ?? {}) }])) as AppSettings;
});
/** Who may sign up from the website right now. */
export const joinKinds = (s: AppSettings) =>
  (["influencer", "brand"] as const).filter((k) =>
    k === "influencer" ? s.modules.influencerLogin && s.influencerLogin.canJoin : s.modules.brandLogin && s.brandLogin.canJoin,
  );
/** Is the privacy page switched on? */
export const hasPrivacy = async () =>
  (await db.$count(schema.sitePages, and(eq(schema.sitePages.slug, "privacy"), eq(schema.sitePages.visible, true)))) > 0;
