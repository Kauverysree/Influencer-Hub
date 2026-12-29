import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { AuthFrame, AuthTabs, LoginForm } from "@/components/auth-forms";
import { SAMPLE_LOGINS } from "@/lib/sample-logins";
import { online } from "@/lib/limits";
import { getMe, homeOf } from "@/lib/session";
import { getSettings, joinKinds } from "@/lib/settings";
export const metadata = { title: "Sign in" };
export default async function Page() {
  const s = await getSettings();
  if (!(await db.select({ id: schema.user.id }).from(schema.user).limit(1)).length) redirect("/setup");
  const me = await getMe();
  if (me) redirect(homeOf(me));
  /* Test passwords are never shown once the app has a web address of its own. The super admin one is not shown at all. */
  const samples = online()
    ? []
    : await db
        .select({ email: schema.user.email })
        .from(schema.user)
        .where(and(eq(schema.user.isSample, true), eq(schema.user.status, "active")));
  return (
    <AuthFrame
      title="Sign in"
      business={s.brand.name}
      note="One sign-in for the office, influencers and brands."
      tabs={<AuthTabs now="in" kinds={joinKinds(s)} />}
    >
      <LoginForm tests={SAMPLE_LOGINS.filter((l) => l.who !== "Super admin" && samples.some((u) => u.email === l.email))} />
    </AuthFrame>
  );
}
