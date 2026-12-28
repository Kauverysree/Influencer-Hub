import Redis from "ioredis";
import { report } from "./logger";

/*
  Redis is optional. Without REDIS_URL the app keeps everything in its own memory and in the database, which is right for
  one copy of the app. With REDIS_URL, several copies share one cache and one set of limits.
  Redis never holds anything that cannot be rebuilt, so when it stops the app carries on without it.
*/
const g = globalThis as unknown as { __hubRedis?: Redis | null; __hubRedisDown?: boolean };
export const PREFIX = "hub:";
export const usesRedis = () => !!process.env.REDIS_URL;

function client() {
  if (g.__hubRedis !== undefined) return g.__hubRedis;
  if (!usesRedis()) return (g.__hubRedis = null);
  const r = new Redis(process.env.REDIS_URL!, {
    connectTimeout: 2000,
    commandTimeout: 400,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 0,
    retryStrategy: (times) => Math.min(times * 250, 5000),
  });
  /* said once when it goes and once when it is back, not on every try */
  r.on("error", (e) => {
    if (!g.__hubRedisDown) {
      g.__hubRedisDown = true;
      report("warn", "redis.down", { message: e.message });
    }
  });
  r.on("ready", () => {
    if (g.__hubRedisDown) report("info", "redis.back");
    g.__hubRedisDown = false;
  });
  return (g.__hubRedis = r);
}
/** Runs something on Redis. Gives back undefined when there is no Redis or it does not answer, so the caller can use its other way. */
export async function viaRedis<T>(work: (r: Redis) => Promise<T>): Promise<T | undefined> {
  const r = client();
  if (r?.status !== "ready") return undefined;
  try {
    return await work(r);
  } catch (e) {
    report("warn", "redis.command", { message: e instanceof Error ? e.message : String(e) });
    return undefined;
  }
}
/** Opens the connection when the app starts, so the first visitor already has it. */
export const openRedis = () => {
  client();
};
export const redisState = () => (!usesRedis() ? "off" : client()?.status === "ready" ? "ok" : "down");
