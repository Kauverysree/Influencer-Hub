import { redirect } from "next/navigation";
import { AuthFrame, ForgotForm } from "@/components/auth-forms";
import { getMe, homeOf } from "@/lib/session";
import { getSettings } from "@/lib/settings";
export const metadata = { title: "Forgot password" };
export default async function Page() {
  const me = await getMe(),
    s = await getSettings();
  if (me) redirect(homeOf(me));
  return (
    <AuthFrame
      title="Forgot your password?"
      business={s.brand.name}
      note="Tell us your email. The office checks that it is really you, then sends a new password."
    >
      <ForgotForm phone={s.contact.phone} />
    </AuthFrame>
  );
}
