import { redirect } from "next/navigation";
import { AuthFrame, PhoneCodeForm } from "@/components/auth-forms";
import { getMe, homeOf } from "@/lib/session";
import { getSettings } from "@/lib/settings";
export const metadata = { title: "Phone code" };
export default async function Page() {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.todo === "password") redirect("/change-password");
  return (
    <AuthFrame
      title="Phone code"
      business={(await getSettings()).brand.name}
      note={
        me.todo === "code"
          ? "Office logins need a second step, so a stolen password alone is not enough. It takes about two minutes."
          : "A second step at sign-in. A stolen password alone is then not enough."
      }
    >
      <PhoneCodeForm on={me.hasCode} must={me.needsCode} />
      {!me.todo && (
        <a href={homeOf(me)} className="link mt-6 inline-block">
          Go back
        </a>
      )}
    </AuthFrame>
  );
}
