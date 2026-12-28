import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { AuthFrame, SetupForm } from "@/components/auth-forms";
import { online } from "@/lib/limits";
import { getSettings } from "@/lib/settings";
export const metadata = { title: "Set up" };
export default async function Page() {
  const s = await getSettings();
  if ((await db.select({ id: schema.user.id }).from(schema.user).limit(1)).length) redirect("/login");
  return (
    <AuthFrame
      title="Create the super admin login"
      business={s.brand.name}
      note="This is your own login. It controls everything in the app, so keep the password to yourself."
    >
      {online() && !process.env.SETUP_CODE ? (
        <p role="alert">
          This app has a web address but no setup code. Add a SETUP_CODE on the server and restart the app. Without it, anyone could claim
          the app.
        </p>
      ) : (
        <SetupForm needsCode={!!process.env.SETUP_CODE} sample={!online()} />
      )}
    </AuthFrame>
  );
}
