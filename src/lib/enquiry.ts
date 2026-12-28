import { getMasters } from "./masters";
import type { Field } from "./fields";
import { getSettings } from "./settings";

/** "instagram.com/name", "@name" and "name" all mean the same account. */
export function instagramName(text: string) {
  const x = text
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .split(/[/?#]/)[0];
  return /^[\w.]{1,30}$/.test(x) ? x : "";
}
/** The two enquiry forms on the website. The screen draws them from this list and the server checks them against it. */
export async function enquiryFields(kind: "brand" | "influencer"): Promise<Field[]> {
  const m = await getMasters(),
    { website: w } = await getSettings();
  const email: Field = { name: "email", label: "Email", type: "email", required: true },
    phone: Field = { name: "phone", label: "Phone", type: "tel", required: true };
  return kind === "brand"
    ? [
        { name: "company", label: "Company name", type: "text", required: true, max: 80 },
        { name: "name", label: "Contact person", type: "text", required: true, max: 80 },
        email,
        phone,
        { name: "industryId", label: "Industry", type: "select", options: m.options("industry") },
        {
          name: "budgetRange",
          label: "Budget range",
          type: "select",
          options: w.budgets.filter(Boolean).map((b) => ({ value: b, label: b })),
        },
        {
          name: "message",
          label: "Campaign requirements",
          type: "textarea",
          required: true,
          max: 1800,
          placeholder: "What you want to promote, who should see it, and when",
        },
      ]
    : [
        { name: "name", label: "Name", type: "text", required: true, max: 80 },
        email,
        phone,
        { name: "instagram", label: "Instagram profile", type: "text", required: true, max: 200, placeholder: "instagram.com/yourname" },
        { name: "followers", label: "Follower count", type: "number" },
        { name: "location", label: "Location", type: "text", max: 80, placeholder: "Coimbatore" },
        { name: "nicheIds", label: "Content category", type: "multi", required: true, options: m.options("niche") },
      ];
}
