import { sql } from "drizzle-orm";
import { db, ensureReady } from "@/db";
import { redisState } from "@/lib/redis";

/** For the load balancer and for a monitor: 200 when the app can do its work, 503 when it cannot reach the database. */
export async function GET() {
  try {
    await ensureReady();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, database: "ok", redis: redisState() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, database: "down", redis: redisState() }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
