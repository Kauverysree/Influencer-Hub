import { notFound } from "next/navigation";
import { getMasters } from "@/lib/masters";
import type { Field } from "@/lib/fields";
import { getSettings, hasPrivacy, joinKinds } from "@/lib/settings";
import { AuthFrame, AuthTabs } from "@/components/auth-forms";
import { JoinForm } from "@/components/site";

export const metadata = { title: "Sign up" };
export default async function Page({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params,
    s = await getSettings(),
    m = await getMasters();
  const kinds = joinKinds(s),
    now = kinds.find((k) => k === kind);
  if (!now) notFound();
  const city: Field = { name: "cityId", label: "City", type: "select", options: m.options("city") },
    phone: Field = { name: "phone", label: "Phone or WhatsApp", type: "tel", required: true };
  const login: Field[] = [
    { name: "email", label: "Email", type: "email", required: true, section: "Your login" },
    {
      name: "password",
      label: "Choose a password",
      type: "password",
      required: true,
      section: "Your login",
      hint: "At least 8 characters.",
    },
  ];
  const fields: Field[] =
    kind === "influencer"
      ? [
          { name: "name", label: "Your name", type: "text", required: true },
          phone,
          { name: "instagram", label: "Instagram username", type: "text", required: true, placeholder: "@username" },
          { name: "followers", label: "Followers", type: "number" },
          { name: "nicheIds", label: "What do you create?", type: "multi", required: true, options: m.options("niche") },
          city,
          ...login,
        ]
      : [
          { name: "name", label: "Business name", type: "text", required: true },
          { name: "contactName", label: "Your name", type: "text", required: true },
          phone,
          { name: "industryId", label: "Industry", type: "select", options: m.options("industry") },
          city,
          ...login,
        ];
  return (
    <AuthFrame
      title="Create your account"
      business={s.brand.name}
      note="We look at every application ourselves and call you before we switch on your login."
      tabs={<AuthTabs now={now} kinds={kinds} />}
    >
      <JoinForm key={now} kind={now} fields={fields} privacy={await hasPrivacy()} />
    </AuthFrame>
  );
}
