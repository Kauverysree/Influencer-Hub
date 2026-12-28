"use server";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { verifyPassword } from "better-auth/crypto";
import { db, schema as t } from "@/db";
import { run } from "@/lib/action";
import { auth } from "@/lib/auth";
import { parseFields, UserError, type Values } from "@/lib/fields";
import { allowed } from "@/lib/limits";
import { passwordProblem } from "@/lib/passwords";
import { setPassword, signOutEverywhere } from "@/lib/server-helpers";
import { homeOf, stepOf } from "@/lib/session";

/* ---------- Own password ---------- */
export async function changeMyPassword(raw: Values) {
  return run(
    () => true,
    async (me) => {
      const v = parseFields(
        [
          { name: "current", label: "Current password", type: "password", required: true },
          { name: "next", label: "New password", type: "password", required: true, max: 100 },
          { name: "again", label: "New password again", type: "password", required: true },
        ],
        raw,
      );
      if (v.next !== v.again) throw new UserError("The two new passwords are not the same.");
      const weak = passwordProblem(v.next, { office: me.portal === "admin", name: me.name, email: me.email });
      if (weak) throw new UserError(weak);
      if (v.next === v.current) throw new UserError("Choose a password that is different from the current one.");
      if (!(await allowed(`password:${me.id}`, 10, 15))) throw new UserError("Too many tries. Wait 15 minutes, then try again.");
      const [a] = await db.select().from(t.account).where(eq(t.account.userId, me.id));
      if (!a?.password || !(await verifyPassword({ hash: a.password, password: v.current })))
        throw new UserError("The current password is not right.");
      await setPassword(me.id, v.next, false);
      return { message: "Password changed. Please sign in with the new one." };
    },
    { evenIfUnfinished: true },
  );
}
/** Ends every session of this person, on every phone and computer. */
export async function signOutAll() {
  return run(
    () => true,
    async (me) => {
      await signOutEverywhere(me.id);
      return { message: "Signed out everywhere" };
    },
    { evenIfUnfinished: true },
  );
}
export async function signOut() {
  await auth.api.signOut({ headers: await headers() }).catch(() => null);
}
export async function readNotifications() {
  return run(
    () => true,
    async (me) => {
      const read = await db
        .update(t.notifications)
        .set({ read: true })
        .where(and(eq(t.notifications.userId, me.id), eq(t.notifications.read, false)))
        .returning({ id: t.notifications.id });
      return { same: !read.length };
    },
  );
}
export async function whereToGo() {
  return run<string>(
    () => true,
    async (me) => ({ data: stepOf(me) ?? homeOf(me), same: true }),
    { evenIfUnfinished: true },
  );
}
