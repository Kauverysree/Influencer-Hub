import type { DB } from "./index";
import * as t from "./schema";
import { PERMISSIONS } from "@/lib/config";

type Item = [name: string, extra?: { color?: string; meta?: Record<string, unknown> }];
const LISTS: { key: string; name: string; hint: string; items: Item[] }[] = [
  {
    key: "niche",
    name: "Niches",
    hint: "What an influencer is known for",
    items: [
      ["Food", { color: "#F6B795" }],
      ["Fashion", { color: "#C6B2F3" }],
      ["Beauty", { color: "#F3A6B9" }],
      ["Travel", { color: "#A3CBF5" }],
      ["Technology", { color: "#B4D3F3" }],
      ["Fitness", { color: "#93D7AE" }],
      ["Family", { color: "#FAD6BE" }],
      ["Comedy", { color: "#D9CBF7" }],
      ["Education", { color: "#7CCFB4" }],
      ["Devotional", { color: "#EFA9CC" }],
      ["Business", { color: "#D0CBDD" }],
      ["Home and decor", { color: "#E8DDB0" }],
      ["Lifestyle", { color: "#C6B2F3" }],
      ["Entertainment", { color: "#F3A6B9" }],
      ["Parenting", { color: "#A3CBF5" }],
      ["Photography", { color: "#93D7AE" }],
    ],
  },
  {
    key: "city",
    name: "Cities",
    hint: "Where influencers and brands are based",
    items: ["Coimbatore", "Chennai", "Madurai", "Tiruchirappalli", "Salem", "Tiruppur", "Erode", "Pollachi", "Tirunelveli", "Vellore"]
      .map((c): Item => [c, { meta: { state: "Tamil Nadu" } }])
      .concat([
        ["Bengaluru", { meta: { state: "Karnataka" } }],
        ["Kochi", { meta: { state: "Kerala" } }],
        ["Hyderabad", { meta: { state: "Telangana" } }],
        ["Mumbai", { meta: { state: "Maharashtra" } }],
      ]),
  },
  {
    key: "language",
    name: "Languages",
    hint: "Languages influencers create in",
    items: [["Tamil"], ["English"], ["Malayalam"], ["Telugu"], ["Kannada"], ["Hindi"]],
  },
  {
    key: "platform",
    name: "Platforms",
    hint: "Social media platforms",
    items: [
      ["Instagram", { color: "#EFA9CC" }],
      ["YouTube", { color: "#F3A6B9" }],
      ["Facebook", { color: "#A3CBF5" }],
      ["Snapchat", { color: "#E8DDB0" }],
      ["Moj", { color: "#F6B795" }],
      ["LinkedIn", { color: "#B4D3F3" }],
      ["X", { color: "#CBC7D6" }],
    ],
  },
  {
    key: "work_type",
    name: "Work types",
    hint: "What an influencer can be booked for",
    items: [["Reel"], ["Story"], ["Post"], ["YouTube video"], ["YouTube Short"], ["Shop visit"], ["Event appearance"], ["Product review"]],
  },
  {
    key: "industry",
    name: "Brand industries",
    hint: "What kind of business a brand is",
    items: [
      ["Food and restaurants"],
      ["Fashion and textiles"],
      ["Jewellery"],
      ["Beauty and salon"],
      ["Electronics"],
      ["Education"],
      ["Real estate"],
      ["Health and fitness"],
      ["Travel and hotels"],
      ["Home and furniture"],
    ],
  },
  {
    key: "deal_stage",
    name: "Campaign stages",
    hint: "The steps a campaign moves through, in order",
    items: [
      ["Enquiry", { color: "#D0CBDD", meta: { kind: "enquiry" } }],
      ["Quote sent", { color: "#C6B2F3", meta: { kind: "enquiry" } }],
      ["Confirmed", { color: "#A3CBF5", meta: { kind: "active" } }],
      ["Content in progress", { color: "#F6B795", meta: { kind: "active" } }],
      ["Completed", { color: "#93D7AE", meta: { kind: "done" } }],
      ["Cancelled", { color: "#F3A6B9", meta: { kind: "lost" } }],
    ],
  },
  {
    key: "request_status",
    name: "Request steps",
    hint: "The steps of a collaboration request. Rename or recolour them. The order of work is fixed",
    items: [
      ["Waiting for review", { color: "#F6B795", meta: { kind: "new" } }],
      ["More details needed", { color: "#C6B2F3", meta: { kind: "info" } }],
      ["Sent to the influencer", { color: "#A3CBF5", meta: { kind: "approved" } }],
      ["Influencer accepted", { color: "#7CCFB4", meta: { kind: "accepted" } }],
      ["Influencer declined", { color: "#F3A6B9", meta: { kind: "declined" } }],
      ["Campaign created", { color: "#93D7AE", meta: { kind: "campaign" } }],
      ["Rejected", { color: "#F3A6B9", meta: { kind: "rejected" } }],
      ["Taken back by the brand", { color: "#D0CBDD", meta: { kind: "withdrawn" } }],
    ],
  },
  {
    key: "payment_method",
    name: "Payment methods",
    hint: "How money was sent or received",
    items: [["UPI"], ["Bank transfer"], ["Cash"], ["Cheque"]],
  },
];

/** A plain first version. The owner should read it, correct it and have a lawyer check it. */
const PRIVACY = `This page says what we keep about you and why.

# What we keep

If you sign up as an influencer: your name, phone, email, city, social media names, follower counts, photos and past work.
If you sign up as a brand: your business name, contact person, phone, email, address and industry.
If you send an enquiry, a request or a message: your name, business, phone, email and what you wrote.
For each campaign: the agreed amount, the date it was paid, the way it was paid and the reference number.
We do not ask for bank, card, PAN or Aadhaar details here, and we do not store them.

# Why we keep it

To introduce brands and influencers to each other, to run the campaigns you agree to, and to contact you about them.

# Who can see it

Our team. The website shows only an influencer's public profile, which can include their Instagram name, and never a phone number or an email address. Brands and influencers talk only to us, never directly to each other, and neither side gets the other's contact details. A brand sees the names, posts and payments of its own campaigns. An influencer sees the brand's name, the work, their own amount and whether it was paid.
We do not sell your details.

# Cookies

We use cookies only for signing in and staying signed in.

# How long we keep it

As long as you work with us. After that we keep only what we need for our records of past campaigns.

# Your choices

You can ask us to show you what we keep, correct it or delete it. You can also take back your agreement. Use the phone number or email at the bottom of this website.`;

const everyPerm = PERMISSIONS.map((p) => p.key);

export async function installDefaults(db: DB) {
  const have = await db.select({ id: t.roles.id }).from(t.roles).limit(1);
  if (have.length) return;
  await db.transaction(async (tx) => {
    await tx.insert(t.roles).values([
      { key: "super_admin", name: "Super admin", portal: "admin", permissions: [], system: true },
      { key: "admin", name: "Admin", portal: "admin", permissions: everyPerm, system: true },
      {
        key: "manager",
        name: "Campaign manager",
        portal: "admin",
        permissions: [
          "influencers.view",
          "influencers.edit",
          "brands.view",
          "brands.edit",
          "requests.manage",
          "shortlists.manage",
          "deals.view",
          "deals.edit",
        ],
      },
      {
        key: "accounts",
        name: "Accounts",
        portal: "admin",
        permissions: ["influencers.view", "brands.view", "deals.view", "money.view", "money.edit", "reports.view"],
      },
      { key: "influencer", name: "Influencer", portal: "influencer", system: true },
      { key: "brand", name: "Brand", portal: "brand", system: true },
    ]);
    for (const [i, l] of LISTS.entries()) {
      await tx.insert(t.masterTypes).values({ key: l.key, name: l.name, hint: l.hint, system: true, sort: i });
      await tx
        .insert(t.masterItems)
        .values(l.items.map(([name, x], sort) => ({ type: l.key, name, sort, color: x?.color ?? null, meta: x?.meta ?? {} })));
    }
    await tx.insert(t.templates).values([
      {
        name: "Share a shortlist",
        audience: "brand",
        sort: 1,
        body: "Hello {name}, here are the influencers we picked for you: {link}\nTell us who you like and we will check their dates. {business}",
      },
      {
        name: "New collaboration offer",
        audience: "influencer",
        sort: 2,
        body: 'Hi {name}, we have a new collaboration for you: "{deal}". Please sign in and accept it here: {link}\n{business}',
      },
      {
        name: "Post reminder",
        audience: "influencer",
        sort: 3,
        body: 'Hi {name}, your post for "{deal}" is due on {due_date}. Please add the link here once it is live: {link}\n{business}',
      },
    ]);
    await tx.insert(t.sitePages).values([
      { slug: "privacy", title: "Privacy", place: "footer", sort: 0, visible: true, body: PRIVACY },
      { slug: "terms", title: "Terms", place: "footer", sort: 1, visible: false, body: "Write your terms here, then switch this page on." },
    ]);
  });
}
