import { asc, isNull } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { MASTER_META, STATUS } from "./config";
import { UserError, type Field, type FieldType, type Option } from "./fields";
import { contactIn } from "./flow";
import { getCustomFields, getMasters } from "./masters";

/* The questions of every form in the app. A form on the screen and the check on the server use the same list. */
const AGES: Option[] = ["13 to 17", "18 to 24", "25 to 34", "35 to 44", "45 and over"].map((x) => ({ value: x, label: x }));
/** Refuses a phone number, an email or a personal account in a text the other side will read. */
export function noContact(label: string, ...texts: (string | null | undefined)[]) {
  for (const text of texts) {
    const hit = text ? contactIn(text) : "";
    if (hit) throw new UserError(`Take "${hit}" out of "${label}". Brands and influencers reach each other only through the office.`);
  }
}
export type Influencer = typeof t.influencers.$inferSelect;
export type Brand = typeof t.brands.$inferSelect;

/** The extra questions the office added by itself. */
async function customFormFields(entity: string, onlyOwner = false): Promise<Field[]> {
  const m = await getMasters();
  return (await getCustomFields(entity))
    .filter((c) => !onlyOwner || c.ownerCanEdit)
    .map((c) => ({
      name: `c_${c.key}`,
      label: c.label,
      type: c.type as FieldType,
      required: c.required,
      section: "More details",
      options:
        c.type === "select"
          ? c.masterType
            ? m.list(c.masterType).map((i) => ({ value: i.name, label: i.name }))
            : c.options.map((o) => ({ value: o, label: o }))
          : undefined,
    }));
}
export async function influencerFields(row?: Influencer, owner = false): Promise<Field[]> {
  const m = await getMasters();
  const fields: Field[] = [
    {
      name: "photo",
      label: "Profile photo",
      type: "image",
      section: "Profile",
      hint: "Shown in a circle. A clear photo of the face works best.",
    },
    { name: "cover", label: "Cover image", type: "image", section: "Profile", hint: "A wide picture behind the name." },
    { name: "name", label: "Name", type: "text", required: true, max: 80, section: "Profile" },
    {
      name: "tagline",
      label: "One-line introduction",
      type: "text",
      max: 120,
      section: "Profile",
      placeholder: "Street food finds across Kongu Nadu",
    },
    { name: "bio", label: "About", type: "textarea", max: 1500, section: "Profile" },
    { name: "nicheIds", label: "Niches", type: "multi", options: m.options("niche", row?.nicheIds), section: "Profile", required: true },
    { name: "languageIds", label: "Languages", type: "multi", options: m.options("language", row?.languageIds), section: "Profile" },
    { name: "cityId", label: "City", type: "select", options: m.options("city", [row?.cityId]), section: "Profile" },
    { name: "audienceWomen", label: "Women in the audience %", type: "number", max: 100, section: "Audience" },
    { name: "audienceAge", label: "Main age group", type: "select", options: AGES, section: "Audience" },
    {
      name: "audiencePlaces",
      label: "Top places",
      type: "text",
      max: 120,
      section: "Audience",
      placeholder: "Coimbatore, Chennai, Bengaluru",
      wide: true,
    },
    { name: "openTo", label: "Open to", type: "multi", options: m.options("work_type", row?.openTo), section: "Working together" },
    { name: "travels", label: "Ready to travel for a shoot", type: "toggle", section: "Working together" },
    { name: "barter", label: "Accepts products instead of payment", type: "toggle", section: "Working together" },
    {
      name: "avoids",
      label: "Will not promote",
      type: "text",
      max: 200,
      section: "Working together",
      placeholder: "Alcohol, betting apps",
    },
    { name: "noticeDays", label: "Days of notice needed", type: "number", max: 365, section: "Working together" },
    { name: "phone", label: "Phone", type: "tel", section: "Contact (never shown to brands)" },
    {
      name: "whatsapp",
      label: "WhatsApp",
      type: "tel",
      section: "Contact (never shown to brands)",
      hint: "Leave empty if it is the same as the phone number.",
    },
    { name: "email", label: "Email", type: "email", section: "Contact (never shown to brands)" },
  ];
  if (!owner)
    fields.push(
      { name: "status", label: "Status", type: "select", options: STATUS, required: true, section: "Website and status" },
      { name: "visible", label: "Show on the website", type: "toggle", section: "Website and status" },
      { name: "featured", label: "Feature on the home page", type: "toggle", section: "Website and status" },
      { name: "sort", label: "Position", type: "number", section: "Website and status", hint: "Smaller numbers come first." },
      { name: "notes", label: "Private notes", type: "textarea", section: "Website and status", hint: "Only your team sees this." },
    );
  return [...fields, ...(await customFormFields("influencer", owner))];
}
export async function profileFields(): Promise<Field[]> {
  const m = await getMasters();
  return [
    { name: "platformId", label: "Platform", type: "select", options: m.options("platform"), required: true },
    { name: "handle", label: "Username", type: "text", max: 80, placeholder: "@username" },
    { name: "url", label: "Profile link", type: "url" },
    { name: "followers", label: "Followers", type: "number", required: true },
    { name: "avgViews", label: "Average views", type: "number" },
    { name: "engagement", label: "Engagement %", type: "decimal", max: 100 },
    { name: "visible", label: "Show on the website", type: "toggle" },
  ];
}
export async function workFields(owner = false): Promise<Field[]> {
  const m = await getMasters();
  const f: Field[] = [
    { name: "image", label: "Cover image", type: "image" },
    { name: "title", label: "What was it?", type: "text", required: true, max: 120, placeholder: "Diwali saree collection reel" },
    { name: "brandName", label: "Brand", type: "text", max: 80 },
    { name: "url", label: "Link to the post", type: "url" },
    { name: "platformId", label: "Platform", type: "select", options: m.options("platform") },
    { name: "workTypeId", label: "Work type", type: "select", options: m.options("work_type") },
    { name: "views", label: "Views", type: "number" },
    { name: "likes", label: "Likes", type: "number" },
    { name: "postedOn", label: "Posted on", type: "date" },
  ];
  if (!owner)
    f.push(
      { name: "visible", label: "Show on the website", type: "toggle" },
      { name: "featured", label: "Show on the home page", type: "toggle" },
    );
  return f;
}
export async function brandFields(row?: Brand, owner = false): Promise<Field[]> {
  const m = await getMasters();
  const f: Field[] = [
    { name: "logo", label: "Logo", type: "image", section: "Brand" },
    { name: "name", label: "Brand name", type: "text", required: true, max: 80, section: "Brand" },
    { name: "industryId", label: "Industry", type: "select", options: m.options("industry", [row?.industryId]), section: "Brand" },
    { name: "cityId", label: "City", type: "select", options: m.options("city", [row?.cityId]), section: "Brand" },
    { name: "website", label: "Website or Instagram link", type: "url", section: "Brand" },
    { name: "contactName", label: "Contact person", type: "text", max: 80, section: "Contact" },
    { name: "phone", label: "Phone", type: "tel", section: "Contact" },
    { name: "whatsapp", label: "WhatsApp", type: "tel", section: "Contact", hint: "Leave empty if it is the same as the phone number." },
    { name: "email", label: "Email", type: "email", section: "Contact" },
    { name: "address", label: "Address", type: "textarea", max: 400, section: "Contact" },
  ];
  if (!owner)
    f.push(
      { name: "status", label: "Status", type: "select", options: STATUS, required: true, section: "Website and status" },
      {
        name: "visible",
        label: "Show the brand on the website",
        type: "toggle",
        section: "Website and status",
        hint: "Ask the brand before you show their name or logo.",
      },
      {
        name: "hidden",
        label: "Hide from the everyday lists",
        type: "toggle",
        section: "Website and status",
        hint: "Nothing is deleted. Campaigns and payments stay as they are.",
      },
      { name: "sort", label: "Position", type: "number", section: "Website and status" },
      { name: "nextFollowUp", label: "Next follow-up", type: "date", section: "Website and status" },
      { name: "notes", label: "Private notes", type: "textarea", section: "Website and status" },
    );
  return [...f, ...(await customFormFields("brand", owner))];
}
export async function dealFields(row?: { stageId: number; brandId: number }): Promise<Field[]> {
  const m = await getMasters();
  const brands = await db
    .select({ id: t.brands.id, name: t.brands.name, status: t.brands.status, hidden: t.brands.hidden })
    .from(t.brands)
    .where(isNull(t.brands.deletedAt))
    .orderBy(asc(t.brands.name));
  return [
    { name: "title", label: "Campaign name", type: "text", required: true, max: 120, placeholder: "Evening collection launch", wide: true },
    {
      name: "brandId",
      label: "Brand",
      type: "select",
      required: true,
      options: brands
        .filter((b) => (b.status !== "inactive" && !b.hidden) || b.id === row?.brandId)
        .map((b) => ({ value: b.id, label: b.name })),
    },
    { name: "stageId", label: "Stage", type: "select", required: true, options: m.options("deal_stage", [row?.stageId]) },
    { name: "startsOn", label: "Starts on", type: "date" },
    { name: "dueOn", label: "All posts live by", type: "date" },
    { name: "paymentDueOn", label: "Brand should pay by", type: "date" },
    {
      name: "brief",
      label: "Brief",
      type: "textarea",
      hint: "The brand and the influencers both read this. Leave out phone numbers and emails.",
    },
    { name: "notes", label: "Private notes", type: "textarea", hint: "Only your team sees this." },
    ...(await customFormFields("deal")),
  ];
}
export async function dealItemFields(money: boolean, keep: number[] = []): Promise<Field[]> {
  const m = await getMasters();
  const people = await db
    .select({ id: t.influencers.id, name: t.influencers.name, status: t.influencers.status })
    .from(t.influencers)
    .where(isNull(t.influencers.deletedAt))
    .orderBy(asc(t.influencers.name));
  const f: Field[] = [
    {
      name: "influencerId",
      label: "Influencer",
      type: "select",
      required: true,
      options: people.filter((p) => p.status === "active" || keep.includes(p.id)).map((p) => ({ value: p.id, label: p.name })),
    },
    { name: "workTypeId", label: "Work type", type: "select", required: true, options: m.options("work_type", keep) },
    { name: "quantity", label: "How many", type: "number", required: true, min: 1, max: 1000 },
    { name: "dueOn", label: "Post by", type: "date" },
    { name: "details", label: "What exactly should they do?", type: "textarea", max: 1500 },
  ];
  if (money)
    f.push(
      { name: "brandAmount", label: "Brand pays (total)", type: "money", required: true },
      {
        name: "commissionType",
        label: "Commission as",
        type: "select",
        required: true,
        options: [
          { value: "percent", label: "Percent" },
          { value: "fixed", label: "Fixed amount" },
        ],
      },
      { name: "commissionPercent", label: "Commission %", type: "decimal", max: 100, when: { name: "commissionType", is: "percent" } },
      { name: "commissionFixed", label: "Commission amount", type: "money", when: { name: "commissionType", is: "fixed" } },
    );
  return f;
}
export const paymentFields = async (): Promise<Field[]> => [
  { name: "amount", label: "Amount", type: "money", required: true, min: 0.01 },
  { name: "paidOn", label: "Date", type: "date", required: true },
  { name: "methodId", label: "Method", type: "select", options: (await getMasters()).options("payment_method") },
  {
    name: "reference",
    label: "Transaction reference",
    type: "text",
    max: 80,
    hint: "The number the bank or UPI app shows. Both sides can see it.",
  },
  {
    name: "note",
    label: "Private note",
    type: "text",
    max: 200,
    wide: true,
    hint: "Only the office sees this. Do not write bank or card numbers.",
  },
];
export const masterFields = (type: string, withColor: boolean): Field[] => [
  { name: "name", label: "Name", type: "text", required: true, max: 60 },
  ...(withColor ? [{ name: "color", label: "Colour", type: "color" } as Field] : []),
  ...(MASTER_META[type] ?? []),
];
