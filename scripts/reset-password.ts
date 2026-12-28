/*
  For the day the super admin is locked out. It can only be run by someone who can open the app's own folder.
  Usage: npx tsx scripts/reset-password.ts [email] [--phone]
  --phone also clears the phone code, for when the phone is lost.
*/
import { createInterface } from "node:readline/promises";
import { eq } from "drizzle-orm";
import { db, ensureReady, schema as t } from "../src/db";
import { easyPassword, setPassword } from "../src/lib/server-helpers";

async function main() {
  const args = process.argv.slice(2),
    given = args.find((a) => a.includes("@"));
  await ensureReady();
  const bosses = await db
    .select({ id: t.user.id, name: t.user.name, email: t.user.email })
    .from(t.user)
    .innerJoin(t.roles, eq(t.roles.id, t.user.roleId))
    .where(eq(t.roles.key, "super_admin"));
  let email = given;
  if (!email && bosses.length > 1) {
    const ask = createInterface({ input: process.stdin, output: process.stdout });
    email = await ask.question(
      `\n  Super admins:\n${bosses.map((b) => `    ${b.email}  (${b.name})`).join("\n")}\n\n  Type the email that needs a new password, then press Enter: `,
    );
    ask.close();
  }
  email = email?.trim().toLowerCase();
  const who = email ? bosses.find((b) => b.email === email) : bosses.length === 1 ? bosses[0] : undefined;
  if (!who) {
    console.log(
      bosses.length
        ? `\n  No super admin uses ${email || "an empty email"}. Nothing was changed. Try again with one of these:\n${bosses.map((b) => `    ${b.email}  (${b.name})`).join("\n")}`
        : "\n  There is no super admin yet. Open the app to create one.",
    );
    process.exit(1);
  }
  const password = easyPassword();
  await setPassword(who.id, password, true);
  await db
    .update(t.user)
    .set({ status: "active", ...(args.includes("--phone") ? { twoFactorEnabled: false } : {}) })
    .where(eq(t.user.id, who.id));
  if (args.includes("--phone")) await db.delete(t.twoFactor).where(eq(t.twoFactor.userId, who.id));
  await db
    .insert(t.activity)
    .values({ userId: who.id, userName: "Recovery file", summary: `New password made for ${who.name} from the app's folder` });
  console.log(
    `\n  New password for ${who.name}\n\n    Email:     ${who.email}\n    Password:  ${password}\n\n  You choose your own password at the next sign-in.\n`,
  );
  process.exit(0);
}
main().catch((e) => {
  console.error(`\n  This did not work: ${e instanceof Error ? e.message : e}\n  Close the Influencer Hub window first, then try again.\n`);
  process.exit(1);
});
