import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins/two-factor";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { online } from "./limits";
import { secret } from "./secret";

const appUrl = process.env.APP_URL?.replace(/\/$/, "");

export const auth = betterAuth({
  secret: secret(),
  logger: { level: "error" },
  baseURL: appUrl,
  /* Online, only the app's own web address is trusted. Without one, only this computer is. */
  trustedOrigins: async (request?: Request) => {
    if (appUrl) return [appUrl];
    const host = request?.headers.get("host") ?? "";
    return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ? [`http://${host}`] : [];
  },
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8 },
  session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
  user: {
    additionalFields: {
      roleId: { type: "number", input: false },
      status: { type: "string", input: false },
      influencerId: { type: "number", input: false, required: false },
      brandId: { type: "number", input: false, required: false },
      mustChangePassword: { type: "boolean", input: false },
    },
  },
  disabledPaths: [
    "/sign-up/email",
    "/update-user",
    "/change-email",
    "/delete-user",
    "/change-password",
    "/set-password",
    "/forget-password",
    "/request-password-reset",
    "/reset-password",
    "/two-factor/send-otp",
    "/two-factor/verify-otp",
    "/two-factor/get-totp-uri",
    "/two-factor/generate-backup-codes",
  ],
  rateLimit: { enabled: true, storage: "database", window: 60, max: 120, customRules: { "/sign-in/email": { window: 60, max: 15 } } },
  advanced: { useSecureCookies: !!appUrl?.startsWith("https://"), cookiePrefix: "hub" },
  /* The second step at sign-in: a 6-digit code from an app on the phone. Ten wrong codes lock it for 15 minutes. */
  plugins: [twoFactor({ issuer: "Influencer Hub", totpOptions: { digits: 6, period: 30 } })],
  databaseHooks: {
    session: {
      create: {
        before: async (s) => {
          const [u] = await db.select().from(schema.user).where(eq(schema.user.id, s.userId));
          if (u?.status === "pending")
            throw new APIError("FORBIDDEN", { message: "Your account is waiting for approval. We will contact you soon." });
          if (u?.isSample && online()) throw new APIError("FORBIDDEN", { message: "Test logins do not work once the app is online." });
          if (u?.status !== "active")
            throw new APIError("FORBIDDEN", { message: "This login is switched off. Contact us if you think this is a mistake." });
        },
      },
    },
  },
});
