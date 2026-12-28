"use server";
import { createHash, timingSafeEqual } from "node:crypto";
import { db, ensureReady, schema as t } from "@/db";
import { log, run } from "@/lib/action";
import { SETTINGS } from "@/lib/config";
import { parseFields, UserError, type Values } from "@/lib/fields";
import { allowed, online } from "@/lib/limits";
import { passwordProblem } from "@/lib/passwords";
import { createLogin, roleId } from "@/lib/server-helpers";

/* ---------- First start ---------- */
/** Takes equally long whether the first or the last letter is wrong, so the code cannot be guessed letter by letter. */
const sameText = (a: string, b: string) => {
  const h = (x: string) => createHash("sha256").update(x).digest();
  return timingSafeEqual(h(a), h(b));
};
export async function firstSetup(raw: Values) {
  return run(null, async () => {
    await ensureReady();
    const v = parseFields(
      [
        { name: "code", label: "Setup code", type: "text" },
        { name: "name", label: "Your name", type: "text", required: true, max: 80 },
        { name: "email", label: "Email", type: "email", required: true },
        { name: "password", label: "Password", type: "password", required: true, max: 100 },
        { name: "sample", label: "Sample data", type: "toggle" },
      ],
      raw,
    );
    if (online() && !process.env.SETUP_CODE)
      throw new UserError("Set a SETUP_CODE on the server first. Without it, anyone could claim this app.");
    if (!(await allowed("setup", 10, 15))) throw new UserError("Too many tries. Wait 15 minutes, then try again.");
    if (process.env.SETUP_CODE && !sameText(v.code, process.env.SETUP_CODE)) throw new UserError("The setup code is not right.");
    const weak = passwordProblem(v.password, { office: true, name: v.name, email: v.email });
    if (weak) throw new UserError(weak);
    if (v.sample && online())
      throw new UserError("Sample data comes with test logins that anyone could use, so it works only on your own computer.");
    const superRole = await roleId("super_admin"),
      done = "Setup is already finished. Please sign in.";
    /* The first one to write this row wins. Anyone else at the same moment waits here, then is turned away. */
    await db.transaction(async (tx) => {
      const first = await tx
        .insert(t.settings)
        .values({ key: "setup-done", value: { at: new Date().toISOString() } })
        .onConflictDoNothing()
        .returning();
      if (!first.length || (await tx.select({ id: t.user.id }).from(t.user).limit(1)).length) throw new UserError(done);
      await createLogin({ name: v.name, email: v.email, password: v.password, roleId: superRole }, tx);
    });
    if (v.sample) await (await import("@/lib/sample")).addSampleData();
    await log({ name: v.name }, "Set up the app");
    return { message: "All set. Signing you in." };
  });
}
export async function clearSampleData() {
  return run("super", async (me) => {
    await (await import("@/lib/sample")).removeSampleData();
    await log(me, "Removed the sample data");
    return { message: "Sample data removed" };
  });
}

/* ---------- Settings ---------- */
export async function saveSettings(key: string, raw: Values) {
  const group = SETTINGS.find((g) => g.key === key);
  return run(group?.perm ?? "super", async (me) => {
    if (!group) throw new UserError("Unknown setting.");
    const value = parseFields(group.fields, raw);
    await db.insert(t.settings).values({ key, value }).onConflictDoUpdate({ target: t.settings.key, set: { value } });
    await log(me, `Changed settings: ${group.title}`);
    return { message: "Settings saved" };
  });
}
