import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { changed } from "./cache";
import { UserError } from "./fields";
import { reportError } from "./logger";
import { can, getMe, switchedOn, type Me } from "./session";

export type Result<T = unknown> = { ok: true; message?: string; go?: string; data?: T } | { ok: false; error: string };
type Done<T> = {
  message?: string;
  go?: string;
  data?: T;
  /** nothing was saved, so nothing has to be drawn again */ same?: boolean;
} | void;

/** Every button in the app goes through here: check the login, check permission, do it, refresh the screen. */
export async function run<T = unknown>(
  perm: string | ((me: Me) => boolean) | null,
  work: (me: Me) => Promise<Done<T>>,
  opts: { evenIfUnfinished?: boolean } = {},
): Promise<Result<T>> {
  let started = false;
  try {
    const me = await getMe();
    if (perm !== null) {
      if (!me) return { ok: false, error: "Your session has ended. Please sign in again." };
      if (me.todo && !opts.evenIfUnfinished)
        return { ok: false, error: me.todo === "password" ? "Choose your own password first." : "Switch on the phone code first." };
      if (!(typeof perm === "string" ? can(me, perm) : perm(me))) return { ok: false, error: "Your login does not allow this." };
      if (typeof perm === "string" && !(await switchedOn(perm))) return { ok: false, error: "This part of the app is switched off." };
    }
    started = true;
    const { same, ...done } = (await work(me as Me)) ?? {};
    if (!same) {
      await changed();
      revalidatePath("/", "layout");
    }
    return { ok: true, ...done };
  } catch (e) {
    /* a save can fail half way, after something else was already stored */
    if (started) await changed();
    if (e instanceof UserError) return { ok: false, error: e.message };
    reportError("save", e);
    return { ok: false, error: "Something went wrong and nothing was saved. Please try again." };
  }
}
export const log = (me: { id?: string; name: string } | null, summary: string, entity = "", entityId: number | null = null) =>
  db.insert(schema.activity).values({ userId: me?.id ?? null, userName: me?.name ?? "Website visitor", summary, entity, entityId });
