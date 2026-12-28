"use server";
import { and, eq, inArray, isNotNull, type SQL } from "drizzle-orm";
import { db, schema as t } from "@/db";
import { log, run } from "@/lib/action";
import { entryId, stillThere } from "@/lib/guards";
import { brandFields, influencerFields, profileFields, workFields } from "@/lib/forms";
import { getMasters, splitCustom } from "@/lib/masters";
import { parseFields, UserError, type Values } from "@/lib/fields";
import { freeSlug, type Tx } from "@/lib/server-helpers";
import { can } from "@/lib/session";
import { notifyBrand, notifyInfluencers } from "@/lib/notify";

const loginStatus = (s: string) => (s === "active" ? "active" : s === "pending" ? "pending" : "blocked");
const needChange = (set: object) => {
  if (!Object.keys(set).length) throw new UserError("Nothing was chosen to change.");
};
/** Changes what the logins of a person or brand may do. Anyone who may no longer sign in is signed out at once. */
async function setLogins(which: SQL, status: string, tx: Tx = db) {
  const users = await tx.update(t.user).set({ status }).where(which).returning({ id: t.user.id });
  if (status !== "active" && users.length)
    await tx.delete(t.session).where(
      inArray(
        t.session.userId,
        users.map((u) => u.id),
      ),
    );
}

/* ---------- Influencers ---------- */
export async function saveInfluencer(id: number | null, raw: Values) {
  return run("influencers.edit", async (me) => {
    const [old] = id
      ? await db
          .select()
          .from(t.influencers)
          .where(eq(t.influencers.id, entryId(id)))
      : [];
    if (id && !old) throw new UserError("This influencer no longer exists.");
    const { base, custom } = splitCustom(parseFields(await influencerFields(old), raw), old?.custom);
    const row = { ...base, audienceAge: base.audienceAge ?? "", sort: base.sort ?? 0, custom } as typeof t.influencers.$inferInsert;
    if (old) {
      const slug = old.name === row.name ? old.slug : await freeSlug(t.influencers, row.name, old.id);
      await db.transaction(async (tx) => {
        await tx
          .update(t.influencers)
          .set({ ...row, slug })
          .where(eq(t.influencers.id, old.id));
        if (old.status !== row.status) await setLogins(eq(t.user.influencerId, old.id), loginStatus(row.status!), tx);
      });
      await log(me, `Changed ${row.name}`, "influencer", old.id);
      return { message: "Changes saved" };
    }
    const [made] = await db
      .insert(t.influencers)
      .values({ ...row, slug: await freeSlug(t.influencers, row.name) })
      .returning({ id: t.influencers.id });
    await log(me, `Added influencer ${row.name}`, "influencer", made.id);
    return { message: `${row.name} added`, go: `/admin/influencers/${made.id}` };
  });
}
export async function setInfluencer(
  id: number,
  change: { visible?: boolean; featured?: boolean; status?: string; verified?: boolean } = {},
) {
  return run("influencers.edit", async (me) => {
    const [row] = await db
      .select()
      .from(t.influencers)
      .where(eq(t.influencers.id, entryId(id)));
    if (!row) throw new UserError("This influencer no longer exists.");
    const set: Partial<typeof row> = {};
    if (typeof change?.visible === "boolean") set.visible = change.visible;
    if (typeof change?.featured === "boolean") set.featured = change.featured;
    if (typeof change?.verified === "boolean") set.verifiedAt = change.verified ? new Date() : null;
    if (change?.status) {
      if (!["active", "pending", "inactive"].includes(change.status)) throw new UserError("Unknown status.");
      set.status = change.status;
      if (row.status === "pending" && change.status === "active") set.visible = true;
    }
    await db.transaction(async (tx) => {
      if (set.status) await setLogins(eq(t.user.influencerId, row.id), loginStatus(set.status), tx);
      if (Object.keys(set).length) await tx.update(t.influencers).set(set).where(eq(t.influencers.id, row.id));
    });
    if (set.status === "active") await notifyInfluencers([row.id], "Your profile is approved. Welcome!", "/creator");
    const message =
      typeof change?.verified === "boolean"
        ? change.verified
          ? `${row.name} is verified`
          : `${row.name} is no longer verified`
        : change.status === "active"
          ? `${row.name} is now active`
          : change.visible === true
            ? `${row.name} is visible to brands`
            : change.visible === false
              ? `${row.name} is hidden from brands`
              : change.featured === true
                ? `${row.name} is featured on the home page`
                : change.featured === false
                  ? `${row.name} is no longer featured`
                  : change.status === "inactive"
                    ? `${row.name} is switched off`
                    : "Saved";
    await log(me, message, "influencer", row.id);
    return { message };
  });
}
export async function bulkInfluencers(ids: number[], what: "show" | "hide" | "delete") {
  return run(what === "delete" ? "influencers.delete" : "influencers.edit", async (me) => {
    const list = (Array.isArray(ids) ? ids : []).map(entryId).slice(0, 500);
    if (!list.length) throw new UserError("Select at least one influencer.");
    const where = inArray(t.influencers.id, list);
    if (what === "delete") {
      await db.transaction(async (tx) => {
        await tx.update(t.influencers).set({ deletedAt: new Date(), visible: false }).where(where);
        await setLogins(inArray(t.user.influencerId, list), "blocked", tx);
      });
    } else
      await db
        .update(t.influencers)
        .set({ visible: what === "show" })
        .where(where);
    const word = what === "delete" ? "moved to the bin" : what === "show" ? "visible to brands" : "hidden from brands";
    await log(me, `${list.length} influencers ${word}`, "influencer");
    return { message: `${list.length} ${word}` };
  });
}
export async function removeInfluencer(id: number) {
  return run("influencers.delete", async (me) => {
    const row = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(t.influencers)
        .set({ deletedAt: new Date(), visible: false })
        .where(eq(t.influencers.id, entryId(id)))
        .returning();
      if (!row) throw new UserError("This influencer no longer exists.");
      await setLogins(eq(t.user.influencerId, row.id), "blocked", tx);
      return row;
    });
    await log(me, `Moved ${row.name} to the bin`, "influencer", row.id);
    return { message: `${row.name} moved to the bin`, go: "/admin/influencers" };
  });
}
export async function saveProfile(influencerId: number, id: number | null, raw: Values) {
  return run("influencers.edit", async () => {
    const v = parseFields(await profileFields(), raw);
    const row = { ...v, avgViews: v.avgViews ?? 0, influencerId: entryId(influencerId) } as typeof t.profiles.$inferInsert;
    if (id)
      stillThere(
        await db
          .update(t.profiles)
          .set(row)
          .where(and(eq(t.profiles.id, entryId(id)), eq(t.profiles.influencerId, row.influencerId)))
          .returning({ id: t.profiles.id }),
      );
    else await db.insert(t.profiles).values(row);
    return { message: "Social profile saved" };
  });
}
export async function removeProfile(id: number) {
  return run("influencers.edit", async () => {
    await db.delete(t.profiles).where(eq(t.profiles.id, entryId(id)));
    return { message: "Social profile removed" };
  });
}
export async function saveRate(influencerId: number, id: number | null, raw: Values) {
  return run(
    (me) => can(me, "influencers.edit") && can(me, "money.view"),
    async () => {
      const m = await getMasters();
      const v = parseFields(
        [
          { name: "workTypeId", label: "Work type", type: "select", options: m.options("work_type"), required: true },
          { name: "amount", label: "Usual price", type: "money", required: true },
          { name: "note", label: "Note", type: "text" },
        ],
        raw,
      );
      const row = { ...v, side: "brand", influencerId: entryId(influencerId) } as typeof t.rates.$inferInsert;
      if (id)
        stillThere(
          await db
            .update(t.rates)
            .set(row)
            .where(and(eq(t.rates.id, entryId(id)), eq(t.rates.influencerId, row.influencerId)))
            .returning({ id: t.rates.id }),
        );
      else await db.insert(t.rates).values(row);
      return { message: "Price saved" };
    },
  );
}
export async function removeRate(id: number) {
  return run(
    (me) => can(me, "influencers.edit") && can(me, "money.view"),
    async () => {
      await db.delete(t.rates).where(eq(t.rates.id, entryId(id)));
      return { message: "Price removed" };
    },
  );
}
export async function saveWork(influencerId: number, id: number | null, raw: Values) {
  return run("influencers.edit", async () => {
    const v = parseFields(await workFields(), raw);
    const row = {
      ...v,
      views: v.views ?? 0,
      likes: v.likes ?? 0,
      influencerId: entryId(influencerId),
      approved: true,
    } as typeof t.works.$inferInsert;
    if (id)
      stillThere(
        await db
          .update(t.works)
          .set(row)
          .where(and(eq(t.works.id, entryId(id)), eq(t.works.influencerId, row.influencerId)))
          .returning({ id: t.works.id }),
      );
    else await db.insert(t.works).values(row);
    return { message: "Work saved" };
  });
}
export async function setWork(id: number, change: { visible?: boolean; approved?: boolean } = {}) {
  return run("influencers.edit", async () => {
    const set: { visible?: boolean; approved?: boolean } = {};
    if (typeof change?.visible === "boolean") set.visible = change.visible;
    if (change?.approved === true) Object.assign(set, { approved: true, visible: true });
    needChange(set);
    const [w] = await db
      .update(t.works)
      .set(set)
      .where(eq(t.works.id, entryId(id)))
      .returning();
    if (!w) throw new UserError("This work no longer exists.");
    if (change?.approved) await notifyInfluencers([w.influencerId], `"${w.title}" is now on the website`, "/creator/work");
    return { message: change.approved ? "Approved and showing" : set.visible ? "Showing on the website" : "Hidden from the website" };
  });
}
export async function removeWork(id: number) {
  return run("influencers.edit", async () => {
    await db.delete(t.works).where(eq(t.works.id, entryId(id)));
    return { message: "Work removed" };
  });
}
/** Adds many influencers at once from a pasted or uploaded sheet. */
export async function importInfluencers(rows: Record<string, string>[]) {
  return run("influencers.edit", async (me) => {
    const m = await getMasters();
    const find = (type: string, name: string) => m.list(type).find((i) => i.name.toLowerCase() === name.trim().toLowerCase())?.id;
    const instagram = find("platform", "Instagram"),
      youtube = find("platform", "YouTube");
    const whole = (s = "") => {
      const x = s.trim().toLowerCase().replace(/[,\s]/g, "");
      const n = parseFloat(x) * (x.endsWith("k") ? 1e3 : x.endsWith("m") ? 1e6 : x.endsWith("l") ? 1e5 : 1);
      return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 2e9) : 0;
    };
    let added = 0;
    const skipped: string[] = [];
    for (const r of (Array.isArray(rows) ? rows : []).slice(0, 500)) {
      const name = String(r.name ?? "")
        .trim()
        .slice(0, 80);
      if (!name) continue;
      const phone = String(r.phone ?? "")
        .trim()
        .slice(0, 20);
      const [dupe] = phone ? await db.select({ id: t.influencers.id }).from(t.influencers).where(eq(t.influencers.phone, phone)) : [];
      if (dupe) {
        skipped.push(name);
        continue;
      }
      const nicheIds = String(r.niche ?? "")
        .split(/[;,/]/)
        .map((x) => find("niche", x))
        .filter(Boolean) as number[];
      const languageIds = String(r.language ?? "")
        .split(/[;,/]/)
        .map((x) => find("language", x))
        .filter(Boolean) as number[];
      const socials = [
        [instagram, r.instagram, r.instagram_followers],
        [youtube, r.youtube, r.youtube_followers],
      ] as const;
      /* each person is saved with their social media, or not at all */
      await db.transaction(async (tx) => {
        const [made] = await tx
          .insert(t.influencers)
          .values({
            name,
            slug: await freeSlug(t.influencers, name, undefined, tx),
            phone,
            email: String(r.email ?? "")
              .trim()
              .toLowerCase()
              .slice(0, 120),
            cityId: find("city", String(r.city ?? "")) ?? null,
            nicheIds,
            languageIds,
            visible: false,
          })
          .returning({ id: t.influencers.id });
        for (const [platformId, handle, followers] of socials)
          if (platformId && (handle || followers))
            await tx.insert(t.profiles).values({
              influencerId: made.id,
              platformId,
              handle: String(handle ?? "")
                .trim()
                .slice(0, 80),
              followers: whole(followers),
            });
      });
      added++;
    }
    if (!added && !skipped.length)
      throw new UserError('No names were found. The first row needs column titles, and one of them must be "name".');
    await log(me, `Imported ${added} influencers`, "influencer");
    return {
      message: `${added} added${skipped.length ? `, ${skipped.length} skipped because the phone number is already saved` : ""}. They stay hidden until you switch them on.`,
      go: "/admin/influencers",
    };
  });
}

/* ---------- Brands ---------- */
export async function saveBrand(id: number | null, raw: Values) {
  return run("brands.edit", async (me) => {
    const [old] = id
      ? await db
          .select()
          .from(t.brands)
          .where(eq(t.brands.id, entryId(id)))
      : [];
    if (id && !old) throw new UserError("This brand no longer exists.");
    const { base, custom } = splitCustom(parseFields(await brandFields(old), raw), old?.custom);
    const row = { ...base, sort: base.sort ?? 0, custom } as typeof t.brands.$inferInsert;
    if (old) {
      await db.transaction(async (tx) => {
        await tx.update(t.brands).set(row).where(eq(t.brands.id, old.id));
        if (old.status !== row.status) await setLogins(eq(t.user.brandId, old.id), loginStatus(row.status!), tx);
      });
      await log(me, `Changed ${row.name}`, "brand", old.id);
      return { message: "Changes saved" };
    }
    const [made] = await db
      .insert(t.brands)
      .values({ ...row, slug: await freeSlug(t.brands, row.name) })
      .returning({ id: t.brands.id });
    await log(me, `Added brand ${row.name}`, "brand", made.id);
    return { message: `${row.name} added`, go: `/admin/brands/${made.id}` };
  });
}
export async function setBrand(id: number, change: { visible?: boolean; status?: string; hidden?: boolean } = {}) {
  return run("brands.edit", async (me) => {
    const set: { visible?: boolean; status?: string; hidden?: boolean } = {};
    if (typeof change?.hidden === "boolean") set.hidden = change.hidden;
    if (typeof change?.visible === "boolean") set.visible = change.visible;
    if (change?.status && ["active", "pending", "inactive"].includes(change.status)) set.status = change.status;
    needChange(set);
    const row = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(t.brands)
        .set(set)
        .where(eq(t.brands.id, entryId(id)))
        .returning();
      if (!row) throw new UserError("This brand no longer exists.");
      if (set.status) await setLogins(eq(t.user.brandId, row.id), loginStatus(set.status), tx);
      return row;
    });
    const message =
      typeof set.hidden === "boolean"
        ? set.hidden
          ? `${row.name} is hidden. Its records stay.`
          : `${row.name} is back in the lists`
        : set.status === "active"
          ? `${row.name} is now active`
          : set.status === "inactive"
            ? `${row.name} is switched off`
            : set.visible === true
              ? `${row.name} is showing on the website`
              : set.visible === false
                ? `${row.name} is hidden from the website`
                : "Saved";
    if (set.status === "active") await notifyBrand(row.id, "Your account is approved. Welcome!", "/partner");
    await log(me, message, "brand", row.id);
    return { message };
  });
}
export async function removeBrand(id: number) {
  return run("brands.delete", async (me) => {
    const row = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(t.brands)
        .set({ deletedAt: new Date(), visible: false })
        .where(eq(t.brands.id, entryId(id)))
        .returning();
      if (!row) throw new UserError("This brand no longer exists.");
      await setLogins(eq(t.user.brandId, row.id), "blocked", tx);
      return row;
    });
    await log(me, `Moved ${row.name} to the bin`, "brand", row.id);
    return { message: `${row.name} moved to the bin`, go: "/admin/brands" };
  });
}

/* ---------- Bin ---------- */
const binPerm = { influencer: "influencers.delete", brand: "brands.delete", deal: "deals.delete" } as const;
type BinKind = keyof typeof binPerm;
export async function restore(kind: BinKind, id: number) {
  return run(
    (me) => kind in binPerm && can(me, binPerm[kind]),
    async (me) => {
      let name = "";
      if (kind === "influencer") {
        const [r] = await db
          .update(t.influencers)
          .set({ deletedAt: null })
          .where(eq(t.influencers.id, entryId(id)))
          .returning();
        name = r?.name;
        if (r) await setLogins(eq(t.user.influencerId, r.id), loginStatus(r.status));
      } else if (kind === "brand") {
        const [r] = await db
          .update(t.brands)
          .set({ deletedAt: null })
          .where(eq(t.brands.id, entryId(id)))
          .returning();
        name = r?.name;
        if (r) await setLogins(eq(t.user.brandId, r.id), loginStatus(r.status));
      } else
        name = (
          await db
            .update(t.deals)
            .set({ deletedAt: null })
            .where(eq(t.deals.id, entryId(id)))
            .returning()
        )[0]?.title;
      if (!name) throw new UserError("This entry no longer exists.");
      await log(me, `Restored ${name}`, kind, id);
      return { message: `${name} restored${kind === "deal" ? "" : ". It stays hidden from brands until you switch it on."}` };
    },
  );
}
export async function purge(kind: BinKind, id: number) {
  return run(
    (me) => kind in binPerm && can(me, binPerm[kind]),
    async (me) => {
      const key = entryId(id);
      if (kind === "influencer") {
        const [used] = await db.select({ id: t.dealItems.id }).from(t.dealItems).where(eq(t.dealItems.influencerId, key)).limit(1);
        if (used)
          throw new UserError(
            "This influencer is part of a campaign, so the record must stay for your accounts. You can leave it in the bin.",
          );
        await db.transaction(async (tx) => {
          const [gone] = await tx
            .select({ id: t.influencers.id })
            .from(t.influencers)
            .where(and(eq(t.influencers.id, key), isNotNull(t.influencers.deletedAt)));
          if (!gone) throw new UserError("Only entries in the bin can be deleted for good.");
          await tx.delete(t.user).where(eq(t.user.influencerId, key));
          await tx.delete(t.influencers).where(eq(t.influencers.id, key));
        });
      } else if (kind === "brand") {
        const [used] = await db.select({ id: t.deals.id }).from(t.deals).where(eq(t.deals.brandId, key)).limit(1);
        if (used) throw new UserError("This brand has campaigns, so the record must stay for your accounts. You can leave it in the bin.");
        await db.transaction(async (tx) => {
          const [gone] = await tx
            .select({ id: t.brands.id })
            .from(t.brands)
            .where(and(eq(t.brands.id, key), isNotNull(t.brands.deletedAt)));
          if (!gone) throw new UserError("Only entries in the bin can be deleted for good.");
          await tx.delete(t.user).where(eq(t.user.brandId, key));
          await tx.delete(t.brands).where(eq(t.brands.id, key));
        });
      } else {
        const [paid] = await db.select({ id: t.payments.id }).from(t.payments).where(eq(t.payments.dealId, key)).limit(1);
        if (paid) throw new UserError("This campaign has payment records, so it must stay for your accounts. You can leave it in the bin.");
        await db.delete(t.deals).where(and(eq(t.deals.id, key), isNotNull(t.deals.deletedAt)));
      }
      await log(me, `Deleted a ${kind} for good`, kind, key);
      return { message: "Deleted for good" };
    },
  );
}
