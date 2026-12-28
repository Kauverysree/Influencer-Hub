"use server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, ensureReady, schema as t } from "@/db";
import { log, run } from "@/lib/action";
import { entryId, isBrand, isInfluencer, stillThere } from "@/lib/guards";
import { brandFields, influencerFields, noContact, profileFields, workFields } from "@/lib/forms";
import { getMasters, getCustomFields, splitCustom } from "@/lib/masters";
import { instagramUrl } from "@/lib/public-people";
import { enquiryFields, instagramName } from "@/lib/enquiry";
import { requestNo } from "@/lib/flow";
import { today } from "@/lib/format";
import { parseFields, UserError, type Field, type Values } from "@/lib/fields";
import { notifyStaff } from "@/lib/notify";
import { passwordProblem } from "@/lib/passwords";
import { createLogin, freeSlug, holdDeal, roleId, slowDown } from "@/lib/server-helpers";
import { getSettings } from "@/lib/settings";
import type { Me } from "@/lib/session";

/* ---------- Anyone on the website ---------- */
export async function join(kind: "influencer" | "brand", raw: Values) {
  return run(null, async () => {
    await ensureReady();
    const s = await getSettings(),
      m = await getMasters();
    if (
      !(kind === "influencer"
        ? s.influencerLogin.canJoin && s.modules.influencerLogin
        : kind === "brand" && s.brandLogin.canJoin && s.modules.brandLogin)
    )
      throw new UserError("Sign-ups are closed right now.");
    if (raw.companyWebsite) return { message: "Sign-up sent" };
    const v = parseFields(
      [
        { name: "name", label: kind === "brand" ? "Business name" : "Your name", type: "text", required: true, max: 80 },
        ...(kind === "brand"
          ? [
              { name: "contactName", label: "Contact person", type: "text", required: true, max: 80 } as Field,
              { name: "industryId", label: "Industry", type: "select", options: m.options("industry") } as Field,
            ]
          : [
              { name: "nicheIds", label: "Niches", type: "multi", required: true, options: m.options("niche") } as Field,
              { name: "instagram", label: "Instagram username", type: "text", max: 60, required: true } as Field,
              { name: "followers", label: "Followers", type: "number" } as Field,
            ]),
        { name: "cityId", label: "City", type: "select", options: m.options("city") },
        { name: "phone", label: "Phone", type: "tel", required: true },
        { name: "email", label: "Email", type: "email", required: true },
        { name: "password", label: "Password", type: "password", required: true, max: 100 },
      ],
      raw,
    );
    if (raw.agree !== true) throw new UserError("Please tick that you agree to how we use your details.");
    const weak = passwordProblem(v.password, { name: v.contactName ?? v.name, email: v.email });
    if (weak) throw new UserError(weak);
    await slowDown("join", 3);
    if ((await db.select({ id: t.user.id }).from(t.user).where(eq(t.user.email, v.email))).length)
      throw new UserError("This email address already has a login. Please sign in.");
    /* the person, their social media and their login are saved together, or not at all */
    const role = await roleId(kind),
      agreedAt = new Date();
    const id = await db.transaction(async (tx) => {
      if (kind === "influencer") {
        const [i] = await tx
          .insert(t.influencers)
          .values({
            name: v.name,
            slug: await freeSlug(t.influencers, v.name, undefined, tx),
            nicheIds: v.nicheIds,
            cityId: v.cityId,
            phone: v.phone,
            email: v.email,
            status: "pending",
            visible: false,
          })
          .returning();
        const insta = m.items.find((x) => x.type === "platform" && x.name === "Instagram") ?? m.list("platform")[0];
        if (insta) {
          const handle = v.instagram.replace(/^@/, "");
          await tx.insert(t.profiles).values({
            influencerId: i.id,
            platformId: insta.id,
            handle: `@${handle}`,
            url: /^[\w.]+$/.test(handle) && insta.name === "Instagram" ? `https://instagram.com/${handle}` : "",
            followers: v.followers ?? 0,
          });
        }
        await createLogin(
          { name: v.name, email: v.email, password: v.password, roleId: role, status: "pending", influencerId: i.id, agreedAt },
          tx,
        );
        return i.id;
      }
      const [b] = await tx
        .insert(t.brands)
        .values({
          name: v.name,
          slug: await freeSlug(t.brands, v.name, undefined, tx),
          contactName: v.contactName,
          industryId: v.industryId,
          cityId: v.cityId,
          phone: v.phone,
          email: v.email,
          status: "pending",
        })
        .returning();
      await createLogin(
        { name: v.contactName, email: v.email, password: v.password, roleId: role, status: "pending", brandId: b.id, agreedAt },
        tx,
      );
      return b.id;
    });
    if (kind === "influencer")
      await notifyStaff("influencers.edit", `${v.name} wants to join as an influencer`, `/admin/influencers/${id}`);
    else await notifyStaff("brands.edit", `${v.name} wants to join as a brand`, `/admin/brands/${id}`);
    return { message: "Sign-up sent" };
  });
}

/** The short forms on the website. A brand becomes a request. An influencer becomes a profile waiting for approval, without a login. */
export async function sendEnquiry(kind: "brand" | "influencer", raw: Values) {
  return run(null, async () => {
    await ensureReady();
    const s = await getSettings(),
      m = await getMasters(),
      done = { message: "Enquiry sent" };
    if (!s.modules.website || !(kind === "brand" ? s.modules.requests : kind === "influencer" && s.influencerLogin.canJoin))
      throw new UserError("This form is switched off right now. Please call us.");
    if (raw.companyWebsite) return done; // a hidden box only robots fill in
    const v = parseFields(await enquiryFields(kind), raw);
    if (raw.agree !== true) throw new UserError("Please tick that you agree to how we use your details.");
    await slowDown("enquiry", 5);
    if (kind === "brand") {
      const message = [v.message, v.industryId && `Industry: ${m.name(v.industryId)}`, v.budgetRange && `Budget range: ${v.budgetRange}`]
        .filter(Boolean)
        .join("\n");
      const [r] = await db
        .insert(t.requests)
        .values({ company: v.company, name: v.name, phone: v.phone, email: v.email, message, source: "website" })
        .returning({ id: t.requests.id });
      await notifyStaff("requests.manage", `New enquiry from ${v.company}`, `/admin/requests/${r.id}`);
      await log(null, `${requestNo(r.id)} received from ${v.company}`, "request", r.id);
      return done;
    }
    const handle = instagramName(v.instagram);
    if (!handle) throw new UserError('Check "Instagram profile". It should look like instagram.com/yourname');
    const insta = m.items.find((x) => x.type === "platform" && x.name === "Instagram"),
      city = m.list("city").find((c) => c.name.toLowerCase() === v.location.toLowerCase());
    /* the same person writing twice is one person, and the form never tells a stranger who is already here */
    const [known] = await db
      .select({ id: t.influencers.id })
      .from(t.influencers)
      .where(and(eq(t.influencers.email, v.email), isNull(t.influencers.deletedAt)))
      .limit(1);
    if (known) {
      await notifyStaff("influencers.edit", `${v.name} sent the influencer form again`, `/admin/influencers/${known.id}`);
      return done;
    }
    const id = await db.transaction(async (tx) => {
      const [i] = await tx
        .insert(t.influencers)
        .values({
          name: v.name,
          slug: await freeSlug(t.influencers, v.name, undefined, tx),
          nicheIds: v.nicheIds,
          cityId: city?.id ?? null,
          phone: v.phone,
          email: v.email,
          status: "pending",
          visible: false,
          notes: [
            `From the website form. Agreed to the use of these details on ${today()}.`,
            v.location && !city && `Location: ${v.location}`,
          ]
            .filter(Boolean)
            .join("\n"),
        })
        .returning({ id: t.influencers.id });
      if (insta)
        await tx.insert(t.profiles).values({
          influencerId: i.id,
          platformId: insta.id,
          handle: `@${handle}`,
          url: instagramUrl(handle),
          followers: v.followers ?? 0,
        });
      return i.id;
    });
    await notifyStaff("influencers.edit", `${v.name} wants to join as an influencer`, `/admin/influencers/${id}`);
    return done;
  });
}

/* ---------- Influencer login ---------- */
async function myWork(me: Me, itemId: number) {
  if (!(await getSettings()).modules.deals) throw new UserError("Campaigns are switched off right now. Please call us.");
  const [x] = await db
    .select({ item: t.dealItems, deal: t.deals })
    .from(t.dealItems)
    .innerJoin(t.deals, eq(t.deals.id, t.dealItems.dealId))
    .where(and(eq(t.dealItems.id, entryId(itemId)), eq(t.dealItems.influencerId, me.influencerId!), isNull(t.deals.deletedAt)));
  if (!x || x.item.answer === "draft") throw new UserError("This campaign is no longer available.");
  if ((await getMasters()).kind(x.deal.stageId) === "lost") throw new UserError("This campaign was cancelled.");
  return x;
}
export async function answerDeal(itemId: number, answer: "accepted" | "declined", note = "") {
  return run(isInfluencer, async (me) => {
    if (!(await getSettings()).influencerLogin.canAnswer) throw new UserError("Please call us to answer this offer.");
    if (!["accepted", "declined"].includes(answer)) throw new UserError("Choose accept or decline.");
    const { item, deal } = await myWork(me, itemId);
    if (item.answer !== "offered") throw new UserError("You already answered this offer. Call us if you want to change it.");
    await db.transaction(async (tx) => {
      await holdDeal(tx, deal.id);
      if (
        answer === "declined" &&
        (
          await tx
            .select({ id: t.payments.id })
            .from(t.payments)
            .where(and(eq(t.payments.dealId, deal.id), eq(t.payments.influencerId, me.influencerId!), isNull(t.payments.removedAt)))
        ).length
      )
        throw new UserError("You were already paid for this campaign. Please call us to change it.");
      const [mine] = await tx
        .update(t.dealItems)
        .set({ answer, answerNote: String(note).slice(0, 500) })
        .where(and(eq(t.dealItems.id, item.id), eq(t.dealItems.influencerId, me.influencerId!), eq(t.dealItems.answer, "offered")))
        .returning({ id: t.dealItems.id });
      if (!mine) throw new UserError("This offer has already changed. Reload the page to see where it stands.");
    });
    await notifyStaff("deals.view", `${me.name} ${answer} ${deal.title}`, `/admin/deals/${deal.id}`);
    await log(me, `${me.name} ${answer} ${deal.title}`, "deal", deal.id);
    return { message: answer === "accepted" ? "Accepted. We will be in touch with the details." : "Declined. Thank you for telling us." };
  });
}
export async function sendPost(itemId: number, raw: Values) {
  return run(isInfluencer, async (me) => {
    const { item, deal } = await myWork(me, itemId);
    if (item.answer !== "accepted") throw new UserError("Accept the offer first.");
    const v = parseFields([{ name: "postUrl", label: "Link to the post", type: "url", required: true }], raw);
    /* the step is checked inside the save, so a post the office approves at this moment stays approved */
    const [sent] = await db
      .update(t.dealItems)
      .set({ postUrl: v.postUrl, postStatus: "submitted", brandFeedback: "", submittedAt: new Date() })
      .where(
        and(
          eq(t.dealItems.id, item.id),
          eq(t.dealItems.influencerId, me.influencerId!),
          eq(t.dealItems.answer, "accepted"),
          inArray(t.dealItems.postStatus, ["waiting", "submitted", "changes"]),
        ),
      )
      .returning({ id: t.dealItems.id });
    if (!sent) throw new UserError("This post is being checked or already approved. Write to the office if the link must change.");
    await notifyStaff("deals.view", `${me.name} sent a post for ${deal.title}`, `/admin/deals/${deal.id}`);
    await log(me, `${me.name} sent a post for ${deal.title}`, "deal", deal.id);
    return { message: "Post sent for checking" };
  });
}
export async function saveMyProfile(raw: Values) {
  return run(isInfluencer, async (me) => {
    if (!(await getSettings()).influencerLogin.canEditProfile) throw new UserError("Please call us to change your profile.");
    const [old] = await db.select().from(t.influencers).where(eq(t.influencers.id, me.influencerId!));
    const { base, custom } = splitCustom(parseFields(await influencerFields(old, true), raw), old.custom);
    noContact(
      "your public profile",
      base.tagline,
      base.bio,
      base.audiencePlaces,
      base.avoids,
      ...(await getCustomFields("influencer")).filter((c) => c.isPublic).map((c) => String(custom[c.key] ?? "")),
    );
    await db
      .update(t.influencers)
      .set({ ...base, audienceAge: base.audienceAge ?? "", custom } as Partial<typeof old>)
      .where(eq(t.influencers.id, old.id));
    await log(me, `${me.name} updated their profile`, "influencer", old.id);
    return { message: "Profile saved" };
  });
}
export async function saveMySocial(id: number | null, raw: Values) {
  return run(isInfluencer, async (me) => {
    if (!(await getSettings()).influencerLogin.canEditProfile) throw new UserError("Please call us to change your profile.");
    const v = parseFields(await profileFields(), raw);
    const row = { ...v, avgViews: v.avgViews ?? 0, influencerId: me.influencerId! } as typeof t.profiles.$inferInsert;
    if (id)
      stillThere(
        await db
          .update(t.profiles)
          .set(row)
          .where(and(eq(t.profiles.id, entryId(id)), eq(t.profiles.influencerId, me.influencerId!)))
          .returning({ id: t.profiles.id }),
      );
    else await db.insert(t.profiles).values(row);
    return { message: "Social profile saved" };
  });
}
export async function removeMySocial(id: number) {
  return run(isInfluencer, async (me) => {
    if (!(await getSettings()).influencerLogin.canEditProfile) throw new UserError("Please call us to change your profile.");
    await db.delete(t.profiles).where(and(eq(t.profiles.id, entryId(id)), eq(t.profiles.influencerId, me.influencerId!)));
    return { message: "Social profile removed" };
  });
}
export async function saveMyWork(id: number | null, raw: Values) {
  return run(isInfluencer, async (me) => {
    const s = await getSettings();
    if (!s.influencerLogin.canAddWork) throw new UserError("Please call us to add your work.");
    const v = parseFields(await workFields(true), raw);
    noContact("your past work", v.title, v.brandName);
    const approved = !s.influencerLogin.checkWork;
    const row = { ...v, views: v.views ?? 0, likes: v.likes ?? 0, influencerId: me.influencerId!, approved } as typeof t.works.$inferInsert;
    if (id)
      stillThere(
        await db
          .update(t.works)
          .set(row)
          .where(and(eq(t.works.id, entryId(id)), eq(t.works.influencerId, me.influencerId!)))
          .returning({ id: t.works.id }),
      );
    else await db.insert(t.works).values(row);
    if (!approved) await notifyStaff("influencers.edit", `${me.name} added work for you to check`, `/admin/influencers/${me.influencerId}`);
    return { message: approved ? "Work saved" : "Saved. It shows on the website once we have checked it." };
  });
}
export async function removeMyWork(id: number) {
  return run(isInfluencer, async (me) => {
    if (!(await getSettings()).influencerLogin.canAddWork) throw new UserError("Please call us to change your work.");
    await db.delete(t.works).where(and(eq(t.works.id, entryId(id)), eq(t.works.influencerId, me.influencerId!)));
    return { message: "Work removed" };
  });
}

/* ---------- Brand login ---------- */
/** The brand tells the office what it thinks. The office decides what the influencer hears. */
export async function checkPost(itemId: number, ok: boolean, feedback = "") {
  return run(isBrand, async (me) => {
    const s = await getSettings();
    if (!s.brandLogin.canApprove || !s.modules.deals) throw new UserError("Please call us about this post.");
    const note = String(feedback).trim().slice(0, 1000);
    if (!ok && !note) throw new UserError("Tell us what should change.");
    const [x] = await db
      .select({ item: t.dealItems, deal: t.deals, brand: t.brands.name, name: t.influencers.name })
      .from(t.dealItems)
      .innerJoin(t.deals, eq(t.deals.id, t.dealItems.dealId))
      .innerJoin(t.brands, eq(t.brands.id, t.deals.brandId))
      .innerJoin(t.influencers, eq(t.influencers.id, t.dealItems.influencerId))
      .where(and(eq(t.dealItems.id, entryId(itemId)), eq(t.deals.brandId, me.brandId!), isNull(t.deals.deletedAt)));
    if (!x) throw new UserError("This post is no longer available.");
    const [done] = await db
      .update(t.dealItems)
      .set({ postStatus: ok === true ? "brand_ok" : "brand_changes", brandFeedback: ok ? "" : note })
      .where(and(eq(t.dealItems.id, x.item.id), eq(t.dealItems.postStatus, "shared")))
      .returning({ id: t.dealItems.id });
    if (!done) throw new UserError("This post is not waiting for your answer.");
    await notifyStaff(
      "deals.view",
      `${x.brand} ${ok ? "is happy with" : "asks for changes on"} ${x.name}'s post`,
      `/admin/deals/${x.deal.id}`,
    );
    await log(me, `${x.brand} ${ok ? "is happy with" : "asks for changes on"} ${x.name}'s post`, "deal", x.deal.id);
    return { message: ok ? "Thank you. The office finishes the rest." : "Sent to the office. They pass it on." };
  });
}
export async function saveMyBrand(raw: Values) {
  return run(isBrand, async (me) => {
    const [old] = await db.select().from(t.brands).where(eq(t.brands.id, me.brandId!));
    const { base, custom } = splitCustom(parseFields(await brandFields(old, true), raw), old.custom);
    await db
      .update(t.brands)
      .set({ ...base, custom } as Partial<typeof old>)
      .where(eq(t.brands.id, old.id));
    await log(me, `${base.name} updated their details`, "brand", old.id);
    return { message: "Details saved" };
  });
}
/* ---------- What the influencer asks for ---------- */
export async function saveMyRate(id: number | null, raw: Values) {
  return run(isInfluencer, async (me) => {
    if (!(await getSettings()).influencerLogin.canEditProfile) throw new UserError("Please call us to change your prices.");
    const m = await getMasters();
    const v = parseFields(
      [
        { name: "workTypeId", label: "Type of work", type: "select", options: m.options("work_type"), required: true },
        { name: "amount", label: "You ask for", type: "money", required: true },
        { name: "note", label: "Note", type: "text", max: 150 },
      ],
      raw,
    );
    const row = { ...v, side: "own", influencerId: me.influencerId! } as typeof t.rates.$inferInsert;
    if (id)
      stillThere(
        await db
          .update(t.rates)
          .set(row)
          .where(and(eq(t.rates.id, entryId(id)), eq(t.rates.influencerId, me.influencerId!), eq(t.rates.side, "own")))
          .returning({ id: t.rates.id }),
      );
    else await db.insert(t.rates).values(row);
    return { message: "Price saved" };
  });
}
export async function removeMyRate(id: number) {
  return run(isInfluencer, async (me) => {
    if (!(await getSettings()).influencerLogin.canEditProfile) throw new UserError("Please call us to change your prices.");
    await db.delete(t.rates).where(and(eq(t.rates.id, entryId(id)), eq(t.rates.influencerId, me.influencerId!), eq(t.rates.side, "own")));
    return { message: "Price removed" };
  });
}
/* ---------- Forgotten password ---------- */
/** The office gets a task and sends a new password. The answer is the same for every email, so nobody can find out who has a login. */
export async function askForPassword(raw: Values) {
  return run(null, async () => {
    await ensureReady();
    const v = parseFields([{ name: "email", label: "Email", type: "email", required: true }], raw);
    await slowDown("password", 5);
    const [u] = await db.select().from(t.user).where(eq(t.user.email, v.email));
    if (u && u.status === "active" && (!u.resetAskedAt || Date.now() - +u.resetAskedAt > 36e5)) {
      await db.update(t.user).set({ resetAskedAt: new Date() }).where(eq(t.user.id, u.id));
      await notifyStaff("users.manage", `${u.name} forgot their password`, `/admin/users?q=${encodeURIComponent(u.email)}`);
      await log({ name: u.name }, `${u.name} asked for a new password`);
    }
    return { message: "Sent" };
  });
}
