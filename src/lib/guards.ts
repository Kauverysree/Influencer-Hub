import { UserError } from "./fields";
import type { Me } from "./session";

/** A number that came from the browser and should be the number of an entry. Anything else is refused. */
export const entryId = (v: unknown) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 2_147_483_647) throw new UserError("That entry could not be found.");
  return n;
};
export const isBrand = (me: Me) => me.portal === "brand" && !!me.brandId;
export const isInfluencer = (me: Me) => me.portal === "influencer" && !!me.influencerId;
/** After changing one entry: says so when it was gone already, instead of pretending that it was saved. */
export function stillThere(changedRows: unknown[]) {
  if (!changedRows.length) throw new UserError("This entry no longer exists. Someone may have removed it.");
}
