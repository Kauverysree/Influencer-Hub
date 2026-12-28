import type { Deal } from "./campaigns";
import { billable } from "./money";

/** Confirmed work added up for each influencer or brand, biggest first. */
export function groupBy(deals: Deal[], by: "influencer" | "brand") {
  const out = new Map<number, { id: number; name: string; deals: Set<number>; billed: number; commission: number; share: number }>();
  for (const d of deals.filter((x) => x.live))
    for (const i of billable(d.items)) {
      const id = by === "brand" ? d.brandId : i.influencerId,
        name = by === "brand" ? d.brand.name : i.name;
      const r = out.get(id) ?? { id, name, deals: new Set<number>(), billed: 0, commission: 0, share: 0 };
      r.deals.add(d.id);
      r.billed += i.brandAmount;
      r.commission += i.commissionAmount;
      r.share += i.influencerAmount;
      out.set(id, r);
    }
  return [...out.values()].sort((a, b) => b.billed - a.billed);
}
