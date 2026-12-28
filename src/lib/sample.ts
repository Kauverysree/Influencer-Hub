import { and, eq, inArray, notInArray } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { requestNo } from "./flow";
import { addDays, rupees, slugify, today } from "./format";
import { dealTotals, splitLine } from "./money";
import { createLogin, roleId } from "./server-helpers";
import { UserError } from "./fields";
import { SAMPLE_LOGINS } from "./sample-logins";

/* Invented people and businesses. The phone numbers are deliberately not real, so no one gets a message by mistake. */
const PEOPLE: [
  name: string,
  tagline: string,
  city: string,
  niches: string[],
  langs: string[],
  insta: number,
  tube: number,
  price: number,
  bio: string,
][] = [
  [
    "Meera Sundar",
    "Street food finds across Kongu Nadu",
    "Coimbatore",
    ["Food", "Travel"],
    ["Tamil", "English"],
    184000,
    62000,
    28000,
    "Meera eats her way through small towns and tells you what is worth the drive. Her viewers trust her because she says so when a dish is not good.",
  ],
  [
    "Karthik Raja",
    "Phones and gadgets, explained in Tamil",
    "Chennai",
    ["Technology"],
    ["Tamil"],
    96000,
    415000,
    55000,
    "Karthik buys, uses and breaks gadgets so his viewers do not have to. Known for long-term reviews after three months of use.",
  ],
  [
    "Nila Ravichandran",
    "Silk sarees and how to drape them",
    "Madurai",
    ["Fashion", "Beauty"],
    ["Tamil", "English"],
    246000,
    38000,
    36000,
    "Nila shows handloom sarees in daylight, with no filters, so the colour you see is the colour you get.",
  ],
  [
    "Arun Prakash",
    "Home workouts with no equipment",
    "Coimbatore",
    ["Fitness"],
    ["Tamil", "English"],
    73000,
    129000,
    22000,
    "A certified trainer who posts one twenty-minute workout every morning at six.",
  ],
  [
    "Divya and Hari",
    "Weekend drives with two kids",
    "Erode",
    ["Family", "Travel"],
    ["Tamil"],
    112000,
    88000,
    26000,
    "A young family that plans short trips under five thousand rupees and shares every bill.",
  ],
  [
    "Sathish Kumaran",
    "Office comedy you will recognise",
    "Tiruppur",
    ["Comedy"],
    ["Tamil"],
    328000,
    204000,
    48000,
    "Sathish plays every person in the office, from the boss to the tea master. His sketches do well with working people in their twenties.",
  ],
  [
    "Priya Lakshmi",
    "Bridal make-up for every skin tone",
    "Salem",
    ["Beauty"],
    ["Tamil", "Telugu"],
    158000,
    21000,
    24000,
    "Priya has done make-up for over four hundred weddings and shares the exact shades she used.",
  ],
  [
    "Joel Anbu",
    "Hill trails and quiet stays",
    "Pollachi",
    ["Travel"],
    ["English", "Malayalam"],
    67000,
    45000,
    19000,
    "Joel looks for places without crowds and always says how to reach them by bus.",
  ],
  [
    "Kavin Selvam",
    "Maths tricks for class ten",
    "Tiruchirappalli",
    ["Education"],
    ["Tamil", "English"],
    54000,
    236000,
    30000,
    "Kavin teaches one board exam problem a day. Parents follow him as much as students do.",
  ],
  [
    "Yazhini Mohan",
    "Small rooms, big ideas",
    "Chennai",
    ["Home and decor"],
    ["Tamil", "English"],
    89000,
    12000,
    18000,
    "Yazhini redoes rented rooms on a small budget and lists where she bought everything.",
  ],
  [
    "Ramya Devi",
    "Temple stories and festival cooking",
    "Tirunelveli",
    ["Devotional", "Food"],
    ["Tamil"],
    141000,
    172000,
    25000,
    "Ramya visits one temple a week and cooks what is offered there.",
  ],
  [
    "Vignesh Balu",
    "Starting a business from your home town",
    "Coimbatore",
    ["Business", "Education"],
    ["Tamil", "English"],
    48000,
    93000,
    21000,
    "Vignesh talks to owners of small factories and shops about how they started and what went wrong.",
  ],
];
const BRANDS: [name: string, industry: string, city: string, contact: string, visible: boolean][] = [
  ["Oriveau Couture", "Fashion and textiles", "Chennai", "Lakshmi Narayanan", true],
  ["Noirelle Chocolatier", "Food and restaurants", "Coimbatore", "Prabhu Dev", true],
  ["Halvorn Audio", "Electronics", "Chennai", "Anitha George", true],
  ["Serelune Skincare", "Beauty and salon", "Chennai", "Revathi S", true],
  ["Amberveil Resorts", "Travel and hotels", "Pollachi", "Thomas Mathew", true],
  ["Elmhaus Living", "Home and furniture", "Coimbatore", "Senthil Nathan", true],
  ["Halcyre Academy", "Education", "Chennai", "Bhuvana K", false],
];
type Line = [person: number, work: string, qty: number, rupees: number, commission: number, answer: string, post: string];
type Plan = {
  title: string;
  brand: number;
  stage: string;
  start: number;
  due: number;
  pay: number;
  brief: string;
  lines: Line[];
  received?: [number, number][];
  paid?: [number, number, number][];
};
const DEALS: Plan[] = [
  {
    title: "Festive gift box launch",
    brand: 1,
    stage: "Completed",
    start: -305,
    due: -288,
    pay: -273,
    brief: "Unbox the festive chocolate box with the family.",
    lines: [
      [4, "Reel", 1, 42000, 20, "accepted", "approved"],
      [10, "YouTube video", 1, 38000, 20, "accepted", "approved"],
    ],
    received: [[-275, 1]],
    paid: [
      [-268, 4, 1],
      [-268, 10, 1],
    ],
  },
  {
    title: "Studio headphones review",
    brand: 2,
    stage: "Completed",
    start: -262,
    due: -240,
    pay: -225,
    brief: "Use them for a week and say what stands out.",
    lines: [
      [1, "YouTube video", 1, 68000, 18, "accepted", "approved"],
      [5, "Reel", 1, 46000, 22, "accepted", "approved"],
    ],
    received: [
      [-238, 0.5],
      [-224, 0.5],
    ],
    paid: [
      [-220, 1, 1],
      [-219, 5, 1],
    ],
  },
  {
    title: "Summer glow routine",
    brand: 3,
    stage: "Completed",
    start: -224,
    due: -205,
    pay: -190,
    brief: "Morning routine with the new sunscreen serum.",
    lines: [[6, "Reel", 2, 52000, 20, "accepted", "approved"]],
    received: [[-192, 1]],
    paid: [[-186, 6, 1]],
  },
  {
    title: "Private villa weekend",
    brand: 4,
    stage: "Completed",
    start: -190,
    due: -170,
    pay: -155,
    brief: "Two nights, three stories a day.",
    lines: [
      [7, "Story", 6, 34000, 20, "accepted", "approved"],
      [4, "Reel", 1, 30000, 20, "accepted", "approved"],
    ],
    received: [[-158, 1]],
    paid: [
      [-150, 7, 1],
      [-150, 4, 1],
    ],
  },
  {
    title: "Couture week",
    brand: 0,
    stage: "Completed",
    start: -150,
    due: -130,
    pay: -115,
    brief: "Three looks from the new silk range, shot in daylight.",
    lines: [
      [2, "Reel", 2, 80000, 22, "accepted", "approved"],
      [6, "Reel", 1, 26000, 20, "accepted", "approved"],
    ],
    received: [[-118, 1]],
    paid: [
      [-112, 2, 1],
      [-112, 6, 1],
    ],
  },
  {
    title: "Dark truffle collection",
    brand: 1,
    stage: "Completed",
    start: -118,
    due: -100,
    pay: -85,
    brief: "Taste test with honest reactions. No scripts.",
    lines: [
      [0, "Reel", 1, 30000, 20, "accepted", "approved"],
      [5, "Reel", 1, 52000, 25, "accepted", "approved"],
    ],
    received: [[-88, 1]],
    paid: [
      [-82, 0, 1],
      [-82, 5, 1],
    ],
  },
  {
    title: "Earbuds long-term review",
    brand: 2,
    stage: "Completed",
    start: -84,
    due: -62,
    pay: -47,
    brief: "Use them for two weeks, then review.",
    lines: [[1, "YouTube video", 1, 110000, 18, "accepted", "approved"]],
    received: [[-50, 1]],
    paid: [[-45, 1, 1]],
  },
  {
    title: "Monsoon suite escape",
    brand: 4,
    stage: "Completed",
    start: -70,
    due: -44,
    pay: -29,
    brief: "One night in the garden suite with the family, plus a story series.",
    lines: [
      [4, "Reel", 1, 28000, 20, "accepted", "approved"],
      [7, "Reel", 1, 21000, 20, "accepted", "approved"],
    ],
    received: [[-31, 0.5]],
    paid: [[-26, 4, 1]],
  },
  {
    title: "Night serum launch",
    brand: 3,
    stage: "Content in progress",
    start: -20,
    due: 4,
    pay: 19,
    brief: "Show the serum in your own evening routine. Please mention that this is a paid partnership.",
    lines: [
      [6, "Reel", 2, 46000, 20, "accepted", "approved"],
      [2, "Story", 3, 18000, 25, "accepted", "shared"],
    ],
    received: [[-10, 0.5]],
    paid: [[-8, 6, 0.5]],
  },
  {
    title: "Evening saree collection",
    brand: 0,
    stage: "Content in progress",
    start: -6,
    due: 16,
    pay: 30,
    brief: "Six sarees from the evening collection. Drape at least two on camera.",
    lines: [
      [2, "Reel", 2, 84000, 22, "accepted", "waiting"],
      [10, "YouTube video", 1, 34000, 20, "offered", "waiting"],
      [4, "Post", 2, 16000, 20, "accepted", "submitted"],
    ],
  },
  {
    title: "Wireless speaker first look",
    brand: 2,
    stage: "Confirmed",
    start: 6,
    due: 24,
    pay: 39,
    brief: "Unboxing and first impressions in Tamil.",
    lines: [
      [1, "YouTube Short", 2, 62000, 20, "accepted", "waiting"],
      [3, "Reel", 1, 24000, 20, "offered", "waiting"],
    ],
  },
  {
    title: "Walnut desk collection",
    brand: 5,
    stage: "Quote sent",
    start: 18,
    due: 40,
    pay: 55,
    brief: "Style a quiet work corner with the new walnut desk.",
    lines: [
      [9, "Reel", 1, 20000, 20, "draft", "waiting"],
      [8, "YouTube video", 1, 34000, 20, "draft", "waiting"],
    ],
  },
  {
    title: "Winter scholar programme",
    brand: 6,
    stage: "Enquiry",
    start: 25,
    due: 45,
    pay: 60,
    brief: "Introduce the programme and the free first class.",
    lines: [[8, "YouTube video", 1, 36000, 20, "draft", "waiting"]],
  },
];
const WORK: [person: number, title: string, brand: string, platform: string, type: string, views: number, likes: number][] = [
  [0, "Six desserts worth dressing up for", "Noirelle Chocolatier", "Instagram", "Reel", 742000, 51000],
  [0, "Biryani trail, part two", "", "YouTube", "YouTube video", 128000, 6400],
  [1, "Ninety days with the same earbuds", "Halvorn Audio", "YouTube", "YouTube video", 512000, 23000],
  [2, "Three ways to drape an evening saree", "Oriveau Couture", "Instagram", "Reel", 1240000, 96000],
  [2, "Which silk is real?", "", "Instagram", "Reel", 865000, 61000],
  [3, "Twenty minutes, no jumping", "", "YouTube", "YouTube video", 203000, 11200],
  [4, "Two slow days at a hill resort", "Amberveil Resorts", "Instagram", "Reel", 318000, 22000],
  [5, "When the boss says quick call", "Noirelle Chocolatier", "Instagram", "Reel", 2310000, 187000],
  [6, "Bridal base that lasts till dinner", "Serelune Skincare", "Instagram", "Reel", 476000, 34000],
  [7, "The quiet side of Valparai", "Amberveil Resorts", "Instagram", "Reel", 154000, 12800],
  [8, "Triangles in eleven minutes", "", "YouTube", "YouTube video", 689000, 31000],
  [9, "One corner, one good chair", "Elmhaus Living", "Instagram", "Reel", 267000, 19500],
  [10, "Navaratri sundal, nine ways", "", "YouTube", "YouTube video", 341000, 17600],
  [11, "How a two-loom shop became a factory", "", "YouTube", "YouTube video", 98000, 5100],
];

/* where each sample request stands, so every screen has something to show */
type Ask = {
  person: number | null;
  brand: number | null;
  state: string;
  ago: number;
  title: string;
  work: string;
  qty: number;
  message: string;
  budget: number;
  need: number;
  price?: number;
  offer?: number;
  question?: string;
  reply?: string;
  reason?: string;
  answer?: string;
};
const ASKS: Ask[] = [
  {
    person: 0,
    brand: 0,
    state: "new",
    ago: 1,
    title: "Boutique preview day",
    work: "Reel",
    qty: 1,
    message: "We want Meera to visit our Chennai boutique and preview the new silk range.",
    budget: 32000,
    need: 20,
  },
  {
    person: 3,
    brand: 0,
    state: "info",
    ago: 3,
    title: "Cashmere lounge wear",
    work: "Reel",
    qty: 2,
    message: "Two reels in our new cashmere lounge set.",
    budget: 40000,
    need: 26,
    question: "Which sizes and colours should Arun wear, and can you send them by the 5th?",
  },
  {
    person: 2,
    brand: 4,
    state: "approved",
    ago: 2,
    title: "Suite stay in silk",
    work: "Reel",
    qty: 1,
    message: "A quiet weekend stay. We want the suite and the breakfast in one reel.",
    budget: 38000,
    need: 28,
    price: 38000,
    offer: 30000,
  },
  {
    person: 2,
    brand: 3,
    state: "approved",
    ago: 4,
    title: "Night cream first week",
    work: "Story",
    qty: 5,
    message: "Five evening stories with the night cream.",
    budget: 20000,
    need: 18,
    price: 20000,
    offer: 15500,
  },
  {
    person: 10,
    brand: 1,
    state: "accepted",
    ago: 5,
    title: "Saffron truffle tasting",
    work: "YouTube video",
    qty: 1,
    message: "Ramya to try our new saffron truffles on a festival day.",
    budget: 42000,
    need: 24,
    price: 42000,
    offer: 33500,
    answer: "Free after the 2nd.",
  },
  {
    person: 5,
    brand: 0,
    state: "declined",
    ago: 12,
    title: "Tailored suit comedy",
    work: "Reel",
    qty: 1,
    message: "A funny reel about our tailored suits at work.",
    budget: 45000,
    need: 8,
    price: 45000,
    offer: 35000,
    answer: "I am away on those dates.",
  },
  {
    person: 1,
    brand: 0,
    state: "rejected",
    ago: 20,
    title: "Leather tech case review",
    work: "YouTube video",
    qty: 1,
    message: "Karthik to review our leather tech case.",
    budget: 15000,
    need: 10,
    reason: "The budget is below what this kind of video costs. We can suggest someone who fits it.",
  },
  {
    person: null,
    brand: null,
    state: "new",
    ago: 0,
    title: "",
    work: "Reel",
    qty: 1,
    message: "We open our second patisserie next month and want food lovers from Coimbatore to visit in the first week.",
    budget: 60000,
    need: 21,
  },
];

export async function addSampleData() {
  const items = await db.select().from(t.masterItems);
  const id = (type: string, name: string) =>
    items.find((i) => i.type === type && i.name === name)?.id ?? items.find((i) => i.type === type)!.id;
  const now = today(),
    day = (n: number) => addDays(now, n),
    at = (n: number, hour = 6) => new Date(`${day(n)}T0${hour}:00:00Z`),
    isSample = true;
  const joined = [-320, -318, -290, -255, -254, -210, -176, -140, -96, -70, -41, -12];

  const people = await db
    .insert(t.influencers)
    .values(
      PEOPLE.map(([name, tagline, city, niches, langs, , , , bio], i) => ({
        name,
        tagline,
        bio,
        slug: slugify(name),
        cityId: id("city", city),
        nicheIds: niches.map((n) => id("niche", n)),
        languageIds: langs.map((l) => id("language", l)),
        phone: `00000 000${String(i + 10)}`,
        email: `${slugify(name)}@example.com`,
        featured: i < 6,
        sort: i,
        isSample,
        createdAt: at(joined[i]),
        verifiedAt: i < 9 ? at(joined[i] + 2) : null,
        visible: i !== 11,
        audienceWomen: [58, 14, 86, 32, 61, 38, 92, 44, 41, 77, 69, 22][i],
        audienceAge: i % 3 === 1 ? "18 to 24" : "25 to 34",
        audiencePlaces: `${city}, Chennai, Bengaluru`,
        openTo: [id("work_type", "Reel"), id("work_type", "Story"), ...(i % 2 ? [id("work_type", "YouTube video")] : [])],
        travels: i % 3 !== 0,
        barter: i === 9,
        avoids: i % 2 ? "Betting and loan apps" : "Alcohol, betting apps",
        noticeDays: 5 + (i % 4) * 2,
      })),
    )
    .returning();
  await db.insert(t.profiles).values(
    PEOPLE.flatMap(([name, , , , , insta, tube], i) => {
      const handle = `sample.${slugify(name).split("-")[0]}`; // clearly made up, so it is nobody's real account
      return [
        {
          influencerId: people[i].id,
          platformId: id("platform", "Instagram"),
          handle: `@${handle}`,
          followers: insta,
          avgViews: Math.round(insta * 0.42),
          engagement: 3 + (i % 5) * 0.7,
        },
        {
          influencerId: people[i].id,
          platformId: id("platform", "YouTube"),
          handle: `@${handle}`,
          followers: tube,
          avgViews: Math.round(tube * 0.3),
          engagement: 2 + (i % 4) * 0.6,
        },
      ];
    }),
  );
  await db.insert(t.rates).values(
    PEOPLE.flatMap(([, , , , , , , price], i) => [
      { influencerId: people[i].id, workTypeId: id("work_type", "Reel"), amount: price * 100 },
      { influencerId: people[i].id, workTypeId: id("work_type", "Story"), amount: Math.round(price * 0.3) * 100 },
      { influencerId: people[i].id, workTypeId: id("work_type", "YouTube video"), amount: Math.round(price * 1.6) * 100 },
      { influencerId: people[i].id, workTypeId: id("work_type", "Reel"), amount: Math.round((price * 0.8) / 500) * 50000, side: "own" },
    ]),
  );
  await db.insert(t.works).values(
    WORK.map(([p, title, brandName, platform, type, views, likes], i) => ({
      influencerId: people[p].id,
      title,
      brandName,
      platformId: id("platform", platform),
      workTypeId: id("work_type", type),
      views,
      likes,
      postedOn: day(-20 - i * 9),
      featured: [0, 2, 3, 6, 7, 9].includes(i),
    })),
  );
  const brands = await db
    .insert(t.brands)
    .values(
      BRANDS.map(([name, industry, city, contactName, visible], i) => ({
        name,
        slug: slugify(name),
        industryId: id("industry", industry),
        cityId: id("city", city),
        contactName,
        visible,
        sort: i,
        phone: `00000 001${String(i + 10)}`,
        email: `${slugify(name)}@example.com`,
        address: `Sample address, ${city}`,
        isSample,
        createdAt: at([-318, -312, -270, -232, -196, -88, -30][i]),
      })),
    )
    .returning();

  const upi = id("payment_method", "UPI"),
    bank = id("payment_method", "Bank transfer");
  let ref = 4100;
  for (const d of DEALS) {
    const [deal] = await db
      .insert(t.deals)
      .values({
        title: d.title,
        brandId: brands[d.brand].id,
        stageId: id("deal_stage", d.stage),
        brief: d.brief,
        startsOn: day(d.start),
        dueOn: day(d.due),
        paymentDueOn: day(d.pay),
        isSample,
        createdAt: at(Math.min(d.start - 8, -1)),
      })
      .returning();
    const lines = await db
      .insert(t.dealItems)
      .values(
        d.lines.map(([p, work, quantity, rupees, commissionValue, answer, postStatus]) => {
          const posted = postStatus !== "waiting";
          return {
            dealId: deal.id,
            influencerId: people[p].id,
            workTypeId: id("work_type", work),
            quantity,
            brandAmount: rupees * 100,
            commissionValue,
            ...splitLine(rupees * 100, "percent", commissionValue),
            dueOn: day(d.due - 3),
            answer,
            postStatus,
            postUrl: posted ? "https://example.com/sample-post" : "",
            submittedAt: posted ? at(Math.min(d.due - 4, -1), 9) : null,
          };
        }),
      )
      .returning();
    const totals = dealTotals(lines, []);
    for (const [when, part] of d.received ?? [])
      await db.insert(t.payments).values({
        direction: "in",
        dealId: deal.id,
        amount: Math.round(totals.total * part),
        paidOn: day(when),
        methodId: bank,
        reference: `SAMPLE${ref++}`,
        verifiedAt: when < -20 ? at(when + 1) : null,
        verifiedBy: when < -20 ? "Test Admin" : "",
        isSample,
        createdAt: at(when),
      });
    for (const [when, p, part] of d.paid ?? []) {
      const due = totals.byInfluencer.find((x) => x.influencerId === people[p].id)!.due;
      await db.insert(t.payments).values({
        direction: "out",
        dealId: deal.id,
        influencerId: people[p].id,
        amount: Math.round(due * part),
        paidOn: day(when),
        methodId: upi,
        reference: `SAMPLE${ref++}`,
        verifiedAt: when < -20 ? at(when + 1) : null,
        verifiedBy: when < -20 ? "Test Admin" : "",
        isSample,
        createdAt: at(when),
      });
    }
    if (d.title === "Night serum launch")
      await db.insert(t.payouts).values({ dealId: deal.id, influencerId: people[2].id, step: "approved", dueOn: day(12) });
    if (d.title === "Evening saree collection")
      await db.insert(t.payouts).values({ dealId: deal.id, influencerId: people[4].id, step: "pending_approval", dueOn: day(35) });
    if (d.title === "Monsoon suite escape")
      await db.insert(t.payouts).values({ dealId: deal.id, influencerId: people[7].id, step: "processing", dueOn: day(-2) });
  }
  const asked = await db
    .insert(t.requests)
    .values(
      ASKS.map((a, i) => ({
        influencerId: a.person === null ? null : people[a.person].id,
        brandId: a.brand === null ? null : brands[a.brand].id,
        groupKey: `sample-${i}`,
        state: a.state,
        title: a.title,
        workTypeId: id("work_type", a.work),
        quantity: a.qty,
        company: a.brand === null ? "Miravelle Patisserie" : BRANDS[a.brand][0],
        name: a.brand === null ? "Deepak" : BRANDS[a.brand][3],
        phone: a.brand === null ? "00000 00201" : brands[a.brand].phone,
        email: a.brand === null ? "miravelle@example.com" : brands[a.brand].email,
        message: a.message,
        brief: a.price ? a.message : "",
        budget: a.budget * 100,
        neededBy: day(a.need),
        brandPrice: a.price ? a.price * 100 : null,
        offerAmount: a.offer ? a.offer * 100 : null,
        question: a.question ?? "",
        reply: a.reply ?? "",
        reason: a.reason ?? "",
        answerNote: a.answer ?? "",
        reviewedAt: ["new", "info"].includes(a.state) ? null : at(-a.ago + 1),
        reviewedBy: ["new", "info"].includes(a.state) ? "" : "Test Admin",
        answeredAt: a.answer ? at(-a.ago + 2, 9) : null,
        source: a.brand === null ? "website" : "brand login",
        isSample,
        createdAt: at(-a.ago - 1),
      })),
    )
    .returning();
  await db.insert(t.messages).values([
    {
      brandId: brands[0].id,
      fromOffice: false,
      author: BRANDS[0][3],
      body: "Can the evening saree reels go live two days earlier? Our private viewing is on the 8th.",
      isSample,
      createdAt: at(-2),
    },
    {
      brandId: brands[0].id,
      fromOffice: true,
      author: "Test Admin",
      body: "Yes, we have moved both reels to the 6th. You will see the drafts before that.",
      readAt: at(-1),
      isSample,
      createdAt: at(-1),
    },
    {
      influencerId: people[2].id,
      fromOffice: true,
      author: "Test Admin",
      body: "The sarees for the evening shoot reach you on Monday. Please send the first reel for checking by the 4th.",
      isSample,
      createdAt: at(-1, 8),
    },
    {
      influencerId: people[0].id,
      fromOffice: false,
      author: PEOPLE[0][0],
      body: "I am free for boutique visits from the 28th.",
      isSample,
      createdAt: at(-1, 9),
    },
  ]);
  await db.insert(t.shortlists).values({
    token: "sample-evening",
    title: "Evening wear picks",
    brandId: brands[0].id,
    message: "Five people who suit evening wear. Tell us who you like and we will check their dates.",
    influencerIds: [2, 10, 4, 6, 5].map((i) => people[i].id),
    isSample,
  });

  const extra: Record<string, Partial<Parameters<typeof createLogin>[0]>> = {
    "Super admin": { name: "Test Super Admin", roleId: await roleId("super_admin") },
    Admin: { name: "Test Admin", roleId: await roleId("admin") },
    Influencer: { name: PEOPLE[2][0], roleId: await roleId("influencer"), influencerId: people[2].id },
    Brand: { name: BRANDS[0][3], roleId: await roleId("brand"), brandId: brands[0].id },
  };
  const users: Record<string, string> = {};
  for (const l of SAMPLE_LOGINS)
    users[l.who] = await createLogin({ email: l.email, password: l.password, isSample, ...extra[l.who] } as Parameters<
      typeof createLogin
    >[0]);
  /* the trail these records would have left, so the history and the news are not empty on a first look */
  const saved = await db.select({ id: t.deals.id, title: t.deals.title }).from(t.deals).where(eq(t.deals.isSample, true)),
    deal = (title: string) => saved.find((d) => d.title === title)!.id,
    admin = "Test Admin";
  await db.insert(t.activity).values(
    [
      {
        userName: admin,
        summary: "Created campaign Evening saree collection",
        entity: "deal",
        entityId: deal("Evening saree collection"),
        createdAt: at(-7),
      },
      {
        userName: admin,
        summary: "Nila Ravichandran: accepted (Evening saree collection)",
        entity: "deal",
        entityId: deal("Evening saree collection"),
        createdAt: at(-6),
      },
      ...asked.flatMap((r, i) => [
        {
          userName: r.name,
          summary: `${requestNo(r.id)} sent by ${r.company}`,
          entity: "request",
          entityId: r.id,
          createdAt: at(-ASKS[i].ago - 1),
        },
        ...(r.offerAmount !== null
          ? [
              {
                userName: admin,
                summary: `Approved and sent to ${PEOPLE[ASKS[i].person!][0]} for ${rupees(r.offerAmount)}`,
                entity: "request",
                entityId: r.id,
                createdAt: at(-ASKS[i].ago + 1),
              },
            ]
          : []),
        ...(r.question
          ? [
              {
                userName: admin,
                summary: `Asked the brand: ${r.question}`,
                entity: "request",
                entityId: r.id,
                createdAt: at(-ASKS[i].ago),
              },
            ]
          : []),
        ...(r.answeredAt
          ? [
              {
                userName: PEOPLE[ASKS[i].person!][0],
                summary: `${PEOPLE[ASKS[i].person!][0]} ${r.state} the request`,
                entity: "request",
                entityId: r.id,
                createdAt: r.answeredAt,
              },
            ]
          : []),
        ...(r.reason
          ? [{ userName: admin, summary: `Rejected: ${r.reason}`, entity: "request", entityId: r.id, createdAt: at(-ASKS[i].ago + 1) }]
          : []),
      ]),
      {
        userName: "Divya and Hari",
        summary: "Divya and Hari sent a post for Evening saree collection",
        entity: "deal",
        entityId: deal("Evening saree collection"),
        createdAt: at(-1),
      },
    ].sort((a, b) => +a.createdAt - +b.createdAt),
  );
  const night = asked.findIndex((r) => r.title === "Night cream first week"),
    hill = asked.findIndex((r) => r.title === "Suite stay in silk"),
    wear = asked.findIndex((r) => r.title === "Cashmere lounge wear"),
    pouch = asked.findIndex((r) => r.title === "Leather tech case review");
  await db.insert(t.notifications).values([
    { userId: users.Influencer, title: `New collaboration request: ${asked[night].title}`, link: "/creator/requests", createdAt: at(-3) },
    { userId: users.Influencer, title: `New collaboration request: ${asked[hill].title}`, link: "/creator/requests", createdAt: at(-1, 7) },
    { userId: users.Influencer, title: "New message from the office", link: "/creator/messages", createdAt: at(-1, 8) },
    {
      userId: users.Brand,
      title: `${requestNo(asked[pouch].id)} was not approved`,
      link: `/partner/requests/${asked[pouch].id}`,
      read: true,
      createdAt: at(-19),
    },
    {
      userId: users.Brand,
      title: `We have a question about ${requestNo(asked[wear].id)}`,
      link: `/partner/requests/${asked[wear].id}`,
      createdAt: at(-3),
    },
    { userId: users.Brand, title: "New message from the office", link: "/partner/messages", createdAt: at(-1) },
  ]);
}

export async function removeSampleData() {
  await db.transaction(async (tx) => {
    const sampleDeals = (await tx.select({ id: t.deals.id }).from(t.deals).where(eq(t.deals.isSample, true))).map((d) => d.id);
    const people = (await tx.select({ id: t.influencers.id }).from(t.influencers).where(eq(t.influencers.isSample, true))).map((d) => d.id);
    const brands = (await tx.select({ id: t.brands.id }).from(t.brands).where(eq(t.brands.isSample, true))).map((d) => d.id);
    /* never throw away real work that was attached to a sample person or brand */
    const [realBrandDeal] = brands.length
      ? await tx
          .select()
          .from(t.deals)
          .where(and(inArray(t.deals.brandId, brands), eq(t.deals.isSample, false)))
          .limit(1)
      : [];
    if (realBrandDeal)
      throw new UserError(
        `Your own campaign "${realBrandDeal.title}" uses a sample brand. Change its brand or delete it for good, then try again.`,
      );
    const [realItem] = people.length
      ? await tx
          .select({ title: t.deals.title })
          .from(t.dealItems)
          .innerJoin(t.deals, eq(t.deals.id, t.dealItems.dealId))
          .where(
            and(inArray(t.dealItems.influencerId, people), sampleDeals.length ? notInArray(t.dealItems.dealId, sampleDeals) : undefined),
          )
          .limit(1)
      : [];
    if (realItem) throw new UserError(`Your own campaign "${realItem.title}" uses a sample influencer. Swap them first, then try again.`);
    if (sampleDeals.length) {
      await tx.delete(t.payments).where(inArray(t.payments.dealId, sampleDeals));
      await tx.delete(t.deals).where(inArray(t.deals.id, sampleDeals));
    }
    const asks = (await tx.select({ id: t.requests.id }).from(t.requests).where(eq(t.requests.isSample, true))).map((d) => d.id);
    for (const [entity, ids] of [
      ["deal", sampleDeals],
      ["influencer", people],
      ["brand", brands],
      ["request", asks],
    ] as const)
      if (ids.length) await tx.delete(t.activity).where(and(eq(t.activity.entity, entity), inArray(t.activity.entityId, ids)));
    for (const table of [t.messages, t.requests, t.shortlists, t.user, t.influencers, t.brands])
      await tx.delete(table).where(eq(table.isSample, true));
  });
}
