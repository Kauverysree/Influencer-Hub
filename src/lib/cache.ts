import { cache } from "react";
import { PREFIX, usesRedis, viaRedis } from "./redis";

/*
  Keeps the answers to questions that are asked on every page: settings, master data, the public list, all campaigns.

  There is one version number for everything. Every save makes it one higher, and an answer is only ever used with the
  version it was made under. So nobody sees an old price or an old name after a save, and nothing has to be cleared by hand.
  With Redis the number is shared, so a save on one copy of the app counts for all of them.
*/
type Entry = { value: unknown; until: number };
type Store = { version: number; missed: boolean; now: string; entries: Map<string, Entry>; flights: Map<string, Promise<unknown>> };
const g = globalThis as unknown as { __hubCache?: Store };
const store = (g.__hubCache ??= { version: 0, missed: false, now: "", entries: new Map(), flights: new Map() });
const VERSION = `${PREFIX}version`;
/** Longest an answer is kept. It only matters for changes made outside the app, such as by hand in the database. */
const KEEP = 60;
/** Most answers kept at once in one copy of the app. */
const MOST = 500;
/** While Redis is away, the other copies cannot tell this one about their saves, so answers are kept only briefly. */
const KEEP_ALONE = 5;

/** Asked once for each page, so one page never mixes two versions. */
const version = cache(async () => {
  if (store.missed && (await viaRedis((r) => r.incr(VERSION))) !== undefined) store.missed = false;
  const shared = await viaRedis((r) => r.get(VERSION));
  return shared === undefined ? `m${store.version}` : `r${shared ?? 0}`;
});

/** Call after anything was saved. */
export async function changed() {
  store.version += 1;
  if (usesRedis() && (await viaRedis((r) => r.incr(VERSION))) === undefined) store.missed = true;
}

/** Shared answers cannot be changed by accident: a page that tries to sort one in place fails at once instead of spoiling it for others. */
function lock<T>(x: T): T {
  if (x === null || typeof x !== "object" || x instanceof Date || Object.isFrozen(x)) return x;
  Object.values(x).forEach(lock);
  return Object.freeze(x);
}

/**
 * Gives the kept answer, or works it out once, however many people ask at the same moment.
 * `share` also keeps it in Redis. Use it only for answers that survive JSON, so without dates.
 */
export async function cached<T>(key: string, load: () => Promise<T>, share = false): Promise<T> {
  const v = await version(),
    id = `${v}:${key}`;
  if (store.now !== v) {
    store.now = v;
    for (const k of store.entries.keys()) if (!k.startsWith(`${v}:`)) store.entries.delete(k);
  }
  const hit = store.entries.get(id);
  if (hit && hit.until > Date.now()) return hit.value as T;
  const flight = store.flights.get(id);
  if (flight) return flight as Promise<T>;
  const keep = usesRedis() && v.startsWith("m") ? KEEP_ALONE : KEEP;
  const work = (async () => {
    const kept = share ? await viaRedis((r) => r.get(PREFIX + id)) : undefined;
    const value = lock(kept ? (JSON.parse(kept) as T) : await load());
    if (share && !kept) await viaRedis((r) => r.set(PREFIX + id, JSON.stringify(value), "EX", keep));
    /* on a quiet day nothing is saved for hours, so the oldest answers make room instead of filling the memory */
    if (store.entries.size >= MOST) store.entries.delete(store.entries.keys().next().value!);
    store.entries.set(id, { value, until: Date.now() + keep * 1000 });
    return value;
  })().finally(() => store.flights.delete(id));
  store.flights.set(id, work);
  return work;
}
