import { redirect } from "next/navigation";
import { AuthFrame, PasswordForm } from "@/components/auth-forms";
import { getMe } from "@/lib/session";
import { getSettings } from "@/lib/settings";
export const metadata = { title: "Change password" };
export default async function Page() {
  const me = await getMe();
  if (!me) redirect("/login");
  return (
    <AuthFrame
      title={me.mustChangePassword ? "Choose your own password" : "Change password"}
      business={(await getSettings()).brand.name}
      note={
        me.mustChangePassword
          ? "You signed in with a temporary password. Pick one that only you know."
          : "You will need to sign in again on all your devices."
      }
    >
      <PasswordForm min={me.portal === "admin" ? 12 : 8} />
    </AuthFrame>
  );
}
