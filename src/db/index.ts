import path from "node:path";
import fs from "node:fs";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzleLite } from "drizzle-orm/pglite";
import { migrate as migrateLite } from "drizzle-orm/pglite/migrator";
import { report } from "@/lib/logger";
import * as schema from "./schema";

/*
  Two ways to store data, same tables:
  - DATABASE_URL set   -> a normal PostgreSQL server (use this online)
  - DATABASE_URL empty -> PostgreSQL built into the app, saved in data/db (works on a laptop with nothing to install)
*/
export type DB = NodePgDatabase<typeof schema>;
export const dataDir = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || "data");

type Store = { db: DB; ready?: Promise<void>; prepare: () => Promise<void> };
const g = globalThis as unknown as { __hub?: Store };
const defaults = async (db: DB) => (await import("./defaults")).installDefaults(db);
/** Any number will do, as long as every copy of the app uses the same one. */
const START_LOCK = 771_001;

function openServer(url: string): Store {
  const { Pool } = require("pg") as typeof import("pg");
  /* All copies of the app together must stay under the server's own limit, which is 100 unless someone changed it. */
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL) || 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 15_000,
    application_name: "influencer-hub",
  });
  /* A connection that breaks while nobody uses it. The pool opens a new one by itself. */
  pool.on("error", (e) => report("warn", "database.connection", { message: e.message }));
  return {
    db: drizzlePg(pool, { schema }),
    /* When several copies start together, one updates the tables and the others wait for it. */
    prepare: async () => {
      const one = await pool.connect();
      try {
        await one.query("set statement_timeout = 0");
        await one.query("select pg_advisory_lock($1)", [START_LOCK]);
        const db = drizzlePg(one, { schema }) as unknown as DB;
        await migratePg(db, { migrationsFolder: folder() });
        await defaults(db);
      } finally {
        one.release(true);
      } // closing the connection also gives back the lock
    },
  };
}
function openBuiltIn(): Store {
  const { PGlite } = require("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
  const dir = path.join(dataDir, "db");
  fs.mkdirSync(dir, { recursive: true });
  const lite = drizzleLite(new PGlite(dir), { schema }),
    db = lite as unknown as DB;
  return {
    db,
    prepare: async () => {
      await migrateLite(lite, { migrationsFolder: folder() });
      await defaults(db);
    },
  };
}
const folder = () => path.resolve(/*turbopackIgnore: true*/ "drizzle");
const store = () => (g.__hub ??= process.env.DATABASE_URL ? openServer(process.env.DATABASE_URL) : openBuiltIn());

/** The database. Opened on first use so building the app never touches it. */
export const db: DB = new Proxy({} as DB, {
  get(_t, prop) {
    const real = store().db as unknown as Record<PropertyKey, unknown>;
    const value = real[prop];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});

/** Creates or updates the tables, then fills in the starting master data. Runs once per start. */
export function ensureReady() {
  const s = store();
  return (s.ready ??= s.prepare().catch((e) => {
    s.ready = undefined;
    throw e;
  }));
}
export { schema };
