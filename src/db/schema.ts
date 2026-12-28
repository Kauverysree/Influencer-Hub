import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/* All money is stored in paise (1 rupee = 100 paise) so totals never drift. */
const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();
const money = (name: string) => bigint(name, { mode: "number" });
/** A choice from master data. The database refuses to delete one that is still in use. */
const master = (name: string) => integer(name).references((): AnyPgColumn => masterItems.id);
/** Only these words may be stored. */
const oneOf = (name: string, column: AnyPgColumn, words: string[]) =>
  check(name, sql`${column} in (${sql.raw(words.map((w) => `'${w}'`).join(", "))})`);
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const deleted = () => timestamp("deleted_at", { withTimezone: true });
const custom = () => jsonb("custom").$type<Record<string, unknown>>().notNull().default({});
const sample = () => boolean("is_sample").notNull().default(false);

/* ---------- Logins (tables used by Better Auth) ---------- */
export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    roleId: integer("role_id")
      .notNull()
      .references((): AnyPgColumn => roles.id),
    status: text("status").notNull().default("pending"), // pending | active | blocked
    influencerId: integer("influencer_id").references((): AnyPgColumn => influencers.id),
    brandId: integer("brand_id").references((): AnyPgColumn => brands.id),
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    /** when they ticked "I agree" at sign-up */
    agreedAt: timestamp("agreed_at", { withTimezone: true }),
    /** when they asked for a new password from the sign-in page */
    resetAskedAt: timestamp("reset_asked_at", { withTimezone: true }),
    isSample: sample(),
  },
  (t) => [
    index("user_influencer").on(t.influencerId),
    index("user_brand").on(t.brandId),
    oneOf("user_status_ok", t.status, ["pending", "active", "blocked"]),
  ],
);
/** Phone codes for the second step of signing in. The secret and the backup codes are stored encrypted. */
export const twoFactor = pgTable(
  "two_factor",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    verified: boolean("verified").notNull().default(true),
    failedVerificationCount: integer("failed_verification_count").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
  },
  (t) => [index("two_factor_user").on(t.userId)],
);
/** Counts tries (sign-ins, forms), so limits survive a restart. */
export const attempts = pgTable(
  "attempts",
  {
    id: id(),
    key: text("key").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attempts_key").on(t.key, t.at)],
);
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user").on(t.userId)],
);
export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("account_user").on(t.userId)],
);
export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("verification_identifier").on(t.identifier)],
);

/* ---------- Configuration ---------- */
export const roles = pgTable("roles", {
  id: id(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  portal: text("portal").notNull().default("admin"), // admin | influencer | brand
  permissions: jsonb("permissions").$type<string[]>().notNull().default([]),
  system: boolean("system").notNull().default(false),
});
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
});
export const masterTypes = pgTable("master_types", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  hint: text("hint").notNull().default(""),
  system: boolean("system").notNull().default(false),
  sort: integer("sort").notNull().default(0),
});
export const masterItems = pgTable(
  "master_items",
  {
    id: id(),
    type: text("type")
      .notNull()
      .references(() => masterTypes.key, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color"),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
    sort: integer("sort").notNull().default(0),
    active: boolean("active").notNull().default(true),
  },
  (t) => [index("master_items_type").on(t.type)],
);
export const customFields = pgTable(
  "custom_fields",
  {
    id: id(),
    entity: text("entity").notNull(), // influencer | brand | deal
    key: text("key").notNull(),
    label: text("label").notNull(),
    type: text("type").notNull(), // text | textarea | number | date | select | toggle | url
    options: jsonb("options").$type<string[]>().notNull().default([]),
    masterType: text("master_type").notNull().default(""), // take the choices from a master list instead
    required: boolean("required").notNull().default(false),
    isPublic: boolean("is_public").notNull().default(false),
    ownerCanEdit: boolean("owner_can_edit").notNull().default(false),
    active: boolean("active").notNull().default(true),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [uniqueIndex("custom_fields_key").on(t.entity, t.key)],
);
export const templates = pgTable("templates", {
  id: id(),
  name: text("name").notNull(),
  audience: text("audience").notNull().default("brand"), // brand | influencer
  body: text("body").notNull(),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});
export const sitePages = pgTable("site_pages", {
  id: id(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  visible: boolean("visible").notNull().default(true),
  place: text("place").notNull().default("footer"), // menu | footer
  sort: integer("sort").notNull().default(0),
});

/* ---------- Influencers ---------- */
export const influencers = pgTable(
  "influencers",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    tagline: text("tagline").notNull().default(""),
    bio: text("bio").notNull().default(""),
    photo: text("photo"),
    cover: text("cover"),
    /** the office has checked that this person and their accounts are real */
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    audienceWomen: integer("audience_women"), // percent
    audienceAge: text("audience_age").notNull().default(""),
    audiencePlaces: text("audience_places").notNull().default(""),
    openTo: integer("open_to").array().notNull().default([]), // work types
    travels: boolean("travels").notNull().default(false),
    barter: boolean("barter").notNull().default(false),
    avoids: text("avoids").notNull().default(""),
    noticeDays: integer("notice_days"),
    cityId: master("city_id"),
    nicheIds: integer("niche_ids").array().notNull().default([]),
    languageIds: integer("language_ids").array().notNull().default([]),
    phone: text("phone").notNull().default(""),
    whatsapp: text("whatsapp").notNull().default(""),
    email: text("email").notNull().default(""),
    status: text("status").notNull().default("active"), // pending | active | inactive
    visible: boolean("visible").notNull().default(true),
    featured: boolean("featured").notNull().default(false),
    sort: integer("sort").notNull().default(0),
    notes: text("notes").notNull().default(""),
    custom: custom(),
    isSample: sample(),
    createdAt: created(),
    updatedAt: updated(),
    deletedAt: deleted(),
  },
  (t) => [
    oneOf("influencers_status_ok", t.status, ["pending", "active", "inactive"]),
    check("influencers_women_ok", sql`${t.audienceWomen} between 0 and 100`),
  ],
);
export const profiles = pgTable(
  "influencer_profiles",
  {
    id: id(),
    influencerId: integer("influencer_id")
      .notNull()
      .references(() => influencers.id, { onDelete: "cascade" }),
    platformId: master("platform_id").notNull(),
    handle: text("handle").notNull().default(""),
    url: text("url").notNull().default(""),
    followers: integer("followers").notNull().default(0),
    avgViews: integer("avg_views").notNull().default(0),
    engagement: doublePrecision("engagement"),
    visible: boolean("visible").notNull().default(true),
    updatedAt: updated(),
  },
  (t) => [index("profiles_influencer").on(t.influencerId)],
);
export const rates = pgTable(
  "influencer_rates",
  {
    id: id(),
    influencerId: integer("influencer_id")
      .notNull()
      .references(() => influencers.id, { onDelete: "cascade" }),
    workTypeId: master("work_type_id").notNull(),
    amount: money("amount").notNull(),
    note: text("note").notNull().default(""),
    /** brand = what a brand usually pays (office only). own = what the influencer asks for. */
    side: text("side").notNull().default("brand"),
  },
  (t) => [
    oneOf("rates_side_ok", t.side, ["brand", "own"]),
    index("rates_influencer").on(t.influencerId),
    check("rates_amount_ok", sql`${t.amount} >= 0`),
  ],
);
export const works = pgTable(
  "works",
  {
    id: id(),
    influencerId: integer("influencer_id")
      .notNull()
      .references(() => influencers.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    brandName: text("brand_name").notNull().default(""),
    url: text("url").notNull().default(""),
    image: text("image"),
    platformId: master("platform_id"),
    workTypeId: master("work_type_id"),
    views: integer("views").notNull().default(0),
    likes: integer("likes").notNull().default(0),
    postedOn: date("posted_on"),
    visible: boolean("visible").notNull().default(true),
    featured: boolean("featured").notNull().default(false),
    approved: boolean("approved").notNull().default(true),
    createdAt: created(),
  },
  (t) => [
    index("works_influencer").on(t.influencerId),
    index("works_shown")
      .on(t.featured, t.postedOn, t.id)
      .where(sql`${t.visible} and ${t.approved}`),
    index("works_to_check")
      .on(t.id)
      .where(sql`not ${t.approved}`),
  ],
);

/* ---------- Brands ---------- */
export const brands = pgTable(
  "brands",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    logo: text("logo"),
    industryId: master("industry_id"),
    cityId: master("city_id"),
    website: text("website").notNull().default(""),
    contactName: text("contact_name").notNull().default(""),
    phone: text("phone").notNull().default(""),
    whatsapp: text("whatsapp").notNull().default(""),
    email: text("email").notNull().default(""),
    address: text("address").notNull().default(""),
    status: text("status").notNull().default("active"),
    visible: boolean("visible").notNull().default(false),
    /** left out of the everyday lists and new campaigns; every record stays */
    hidden: boolean("hidden").notNull().default(false),
    sort: integer("sort").notNull().default(0),
    nextFollowUp: date("next_follow_up"),
    notes: text("notes").notNull().default(""),
    custom: custom(),
    isSample: sample(),
    createdAt: created(),
    updatedAt: updated(),
    deletedAt: deleted(),
  },
  (t) => [oneOf("brands_status_ok", t.status, ["pending", "active", "inactive"])],
);

/* ---------- Requests: a brand asks the office for one influencer ---------- */
export const REQUEST_STATES = ["new", "info", "approved", "accepted", "declined", "campaign", "rejected", "withdrawn"] as const;
export const requests = pgTable(
  "requests",
  {
    id: id(),
    brandId: integer("brand_id").references(() => brands.id, { onDelete: "set null" }),
    influencerId: integer("influencer_id").references(() => influencers.id, { onDelete: "set null" }),
    /** requests sent together in one form share this */
    groupKey: text("group_key").notNull().default(""),
    state: text("state").notNull().default("new"),
    company: text("company").notNull(),
    name: text("name").notNull(),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    title: text("title").notNull().default(""),
    workTypeId: master("work_type_id"),
    quantity: integer("quantity").notNull().default(1),
    /** what the brand wrote. The influencer never sees this text. */
    message: text("message").notNull().default(""),
    budget: money("budget"), // proposed by the brand
    neededBy: date("needed_by"),
    /* filled in by the office when it approves */
    brief: text("brief").notNull().default(""), // what the influencer reads
    brandPrice: money("brand_price"),
    offerAmount: money("offer_amount"),
    question: text("question").notNull().default(""), // asked by the office
    reply: text("reply").notNull().default(""), // answered by the brand
    reason: text("reason").notNull().default(""), // shown to the brand when it is rejected
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedBy: text("reviewed_by").notNull().default(""),
    /* the influencer's answer, sent to the office only */
    answerNote: text("answer_note").notNull().default(""),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    dealId: integer("deal_id").references((): AnyPgColumn => deals.id, { onDelete: "set null" }),
    source: text("source").notNull().default("website"),
    notes: text("notes").notNull().default(""), // office remarks
    isSample: sample(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("requests_brand").on(t.brandId),
    index("requests_influencer").on(t.influencerId),
    index("requests_state").on(t.state),
    index("requests_deal").on(t.dealId),
    index("requests_group").on(t.groupKey),
    index("requests_created").on(t.createdAt),
    oneOf("requests_state_ok", t.state, [...REQUEST_STATES]),
    check("requests_quantity_ok", sql`${t.quantity} > 0`),
    check("requests_offer_ok", sql`${t.offerAmount} is null or ${t.brandPrice} is null or ${t.offerAmount} <= ${t.brandPrice}`),
  ],
);
/** Every brand and every influencer has one conversation, always with the office and never with each other. */
export const messages = pgTable(
  "messages",
  {
    id: id(),
    brandId: integer("brand_id").references(() => brands.id, { onDelete: "cascade" }),
    influencerId: integer("influencer_id").references(() => influencers.id, { onDelete: "cascade" }),
    fromOffice: boolean("from_office").notNull(),
    author: text("author").notNull(),
    body: text("body").notNull(),
    about: text("about").notNull().default(""),
    readAt: timestamp("read_at", { withTimezone: true }),
    isSample: sample(),
    createdAt: created(),
  },
  (t) => [
    index("messages_brand").on(t.brandId, t.id),
    index("messages_influencer").on(t.influencerId, t.id),
    index("messages_unread")
      .on(t.brandId, t.influencerId)
      .where(sql`${t.readAt} is null and not ${t.fromOffice}`),
    check("messages_one_side", sql`(${t.brandId} is null) <> (${t.influencerId} is null)`),
  ],
);
export const shortlists = pgTable("shortlists", {
  id: id(),
  token: text("token").notNull().unique(),
  title: text("title").notNull(),
  brandId: integer("brand_id").references(() => brands.id, { onDelete: "set null" }),
  message: text("message").notNull().default(""),
  influencerIds: integer("influencer_ids").array().notNull().default([]),
  expiresOn: date("expires_on"),
  active: boolean("active").notNull().default(true),
  views: integer("views").notNull().default(0),
  isSample: sample(),
  createdAt: created(),
});

/* ---------- Deals, and who has paid ---------- */
export const deals = pgTable(
  "deals",
  {
    id: id(),
    title: text("title").notNull(),
    brandId: integer("brand_id")
      .notNull()
      .references(() => brands.id),
    stageId: master("stage_id").notNull(),
    brief: text("brief").notNull().default(""),
    startsOn: date("starts_on"),
    dueOn: date("due_on"),
    paymentDueOn: date("payment_due_on"),
    notes: text("notes").notNull().default(""),
    custom: custom(),
    isSample: sample(),
    createdAt: created(),
    updatedAt: updated(),
    deletedAt: deleted(),
  },
  (t) => [index("deals_brand").on(t.brandId), index("deals_stage").on(t.stageId)],
);
export const dealItems = pgTable(
  "deal_items",
  {
    id: id(),
    dealId: integer("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    influencerId: integer("influencer_id")
      .notNull()
      .references(() => influencers.id),
    workTypeId: master("work_type_id").notNull(),
    quantity: integer("quantity").notNull().default(1),
    details: text("details").notNull().default(""),
    brandAmount: money("brand_amount").notNull().default(0),
    commissionType: text("commission_type").notNull().default("percent"), // percent | fixed
    commissionValue: doublePrecision("commission_value").notNull().default(0), // percent, or paise when fixed
    commissionAmount: money("commission_amount").notNull().default(0),
    influencerAmount: money("influencer_amount").notNull().default(0),
    dueOn: date("due_on"),
    answer: text("answer").notNull().default("offered"), // draft | offered | accepted | declined
    answerNote: text("answer_note").notNull().default(""),
    postUrl: text("post_url").notNull().default(""),
    postStatus: text("post_status").notNull().default("waiting"), // waiting | submitted (office checks) | shared (brand checks) | brand_ok | brand_changes | changes | approved
    feedback: text("feedback").notNull().default(""), // from the office to the influencer
    brandFeedback: text("brand_feedback").notNull().default(""), // from the brand to the office
    requestId: integer("request_id").references(() => requests.id, { onDelete: "set null" }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
  },
  (t) => [
    index("items_deal").on(t.dealId),
    index("items_influencer").on(t.influencerId),
    index("items_request").on(t.requestId),
    oneOf("items_answer_ok", t.answer, ["draft", "offered", "accepted", "declined"]),
    oneOf("items_post_ok", t.postStatus, ["waiting", "submitted", "shared", "brand_ok", "brand_changes", "changes", "approved"]),
    oneOf("items_commission_ok", t.commissionType, ["percent", "fixed"]),
    check("items_quantity_ok", sql`${t.quantity} > 0`),
    check(
      "items_amounts_ok",
      sql`${t.brandAmount} >= 0 and ${t.commissionAmount} >= 0 and ${t.influencerAmount} >= 0 and ${t.commissionAmount} + ${t.influencerAmount} = ${t.brandAmount}`,
    ),
  ],
);
export const payments = pgTable(
  "payments",
  {
    id: id(),
    direction: text("direction").notNull(), // in = from the brand, out = to an influencer, back = returned to the brand
    dealId: integer("deal_id")
      .notNull()
      .references(() => deals.id),
    influencerId: integer("influencer_id").references(() => influencers.id),
    amount: money("amount").notNull(),
    paidOn: date("paid_on").notNull(),
    note: text("note").notNull().default(""),
    methodId: master("method_id"),
    reference: text("reference").notNull().default(""),
    /** someone compared this record with the bank statement */
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verifiedBy: text("verified_by").notNull().default(""),
    /** a removed record stays here, but is left out of every total */
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedBy: text("removed_by").notNull().default(""),
    isSample: sample(),
    createdAt: created(),
  },
  (t) => [
    index("payments_deal").on(t.dealId),
    index("payments_influencer").on(t.influencerId),
    oneOf("payments_direction_ok", t.direction, ["in", "out", "back"]),
    check("payments_amount_ok", sql`${t.amount} > 0`),
    check("payments_person_ok", sql`(${t.direction} = 'out') = (${t.influencerId} is not null)`),
  ],
);

/** Where one influencer's money for one campaign stands. Paid and partly paid are never set by hand: they follow from the records above. */
export const PAYOUT_STEPS = ["not_initiated", "pending_approval", "approved", "processing", "cancelled"] as const;
export const payouts = pgTable(
  "payouts",
  {
    id: id(),
    dealId: integer("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    influencerId: integer("influencer_id")
      .notNull()
      .references(() => influencers.id, { onDelete: "cascade" }),
    step: text("step").notNull().default("not_initiated"),
    dueOn: date("due_on"),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("payouts_one").on(t.dealId, t.influencerId),
    index("payouts_influencer").on(t.influencerId),
    oneOf("payouts_step_ok", t.step, [...PAYOUT_STEPS]),
  ],
);

/* ---------- Notifications and history ---------- */
export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    link: text("link").notNull().default(""),
    read: boolean("read").notNull().default(false),
    createdAt: created(),
  },
  (t) => [index("notifications_user").on(t.userId, t.id)],
);
export const activity = pgTable(
  "activity",
  {
    id: id(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    userName: text("user_name").notNull(),
    summary: text("summary").notNull(),
    entity: text("entity").notNull().default(""),
    entityId: integer("entity_id"),
    createdAt: created(),
  },
  (t) => [index("activity_entity").on(t.entity, t.entityId), index("activity_user").on(t.userId)],
);
export const files = pgTable(
  "files",
  {
    name: text("name").primaryKey(),
    owner: text("owner").notNull(),
    createdAt: created(),
  },
  (t) => [index("files_owner").on(t.owner)],
);
