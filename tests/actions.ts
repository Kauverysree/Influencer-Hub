import crypto from "node:crypto";
import fs from "node:fs";
import type { Pool } from "pg";

/*
  Talks to the app the way a browser does, but without a browser: signs in, opens pages, and presses any button by its name.
  Every button that saves something is listed by the build, so a new one is tested without anyone adding it here.
*/
type Listed = { exportedName: string; filename: string; workers: Record<string, unknown> };
const listed = () => JSON.parse(fs.readFileSync(".next/server/server-reference-manifest.json", "utf8")).node as Record<string, Listed>;
const hidden = (s: string) => /^\(.*\)$/.test(s) || s === "page";

export function allActions() {
  return Object.entries(listed()).map(([id, a]) => ({
    id,
    name: a.exportedName,
    file: a.filename,
    path:
      "/" +
      Object.keys(a.workers)[0]
        .replace(/^app\//, "")
        .split("/")
        .filter((s) => !hidden(s))
        .map((s) => (s.startsWith("[") ? "1" : s))
        .join("/"),
  }));
}
export type Answer = { ok: boolean; error?: string; message?: string; go?: string; data?: unknown; status: number };

export class Client {
  private jar = new Map<string, string>();
  constructor(
    readonly base: string,
    readonly ip = "10.0.0.1",
  ) {}
  private headers(more: Record<string, string> = {}) {
    return { cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "), origin: this.base, "x-forwarded-for": this.ip, ...more };
  }
  private keep(r: Response) {
    for (const c of r.headers.getSetCookie()) {
      const [pair] = c.split(";"),
        at = pair.indexOf("=");
      if (/max-age=0/i.test(c)) this.jar.delete(pair.slice(0, at));
      else this.jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    return r;
  }
  /** The same login on another copy of the app. */
  on(base: string) {
    const c = new Client(base, this.ip);
    c.jar = this.jar;
    return c;
  }
  /** Uses the session of someone who signed in already. */
  share(from: Client) {
    this.jar = from.jar;
  }
  async signIn(email: string, password: string) {
    const r = await fetch(`${this.base}/api/auth/sign-in/email`, {
      method: "POST",
      headers: this.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ email, password }),
    });
    this.keep(r);
    return r.status;
  }
  get(path: string, headers: Record<string, string> = {}) {
    return fetch(this.base + path, { headers: this.headers(headers), redirect: "manual" });
  }
  post(path: string, body: BodyInit, headers: Record<string, string> = {}) {
    return fetch(this.base + path, { method: "POST", headers: this.headers(headers), body, redirect: "manual" });
  }
  /** Presses a button. The answer is read from the same stream the browser gets. */
  async press(name: string, ...args: unknown[]): Promise<Answer> {
    const a = allActions().find((x) => x.name === name);
    if (!a) throw new Error(`There is no action called ${name}.`);
    return this.send(a, args);
  }
  async send(a: { id: string; path: string }, args: unknown[]): Promise<Answer> {
    const r = await this.post(a.path, JSON.stringify(args), {
      "next-action": a.id,
      "content-type": "text/plain;charset=UTF-8",
      accept: "text/x-component",
    });
    this.keep(r);
    const text = await r.text(),
      line = text.split("\n").find((l) => /^\w+:\{"ok":/.test(l));
    return line
      ? { ...JSON.parse(line.slice(line.indexOf(":") + 1)), status: r.status }
      : { ok: false, error: `no answer: ${text.slice(0, 200)}`, status: r.status };
  }
}
/** A short mark for everything in the database that matters. Two equal marks mean that nothing was changed. */
const LOOSE = ["session", "rate_limit", "attempts", "verification"];
export async function mark(pool: Pool) {
  const names = (await pool.query("select tablename as n from pg_tables where schemaname = 'public' order by 1")).rows
    .map((r) => r.n as string)
    .filter((n) => !LOOSE.includes(n));
  const out: Record<string, string> = {};
  for (const n of names)
    out[n] = (
      await pool.query(`select md5(coalesce(string_agg(md5(x::text), '' order by md5(x::text)), '')) as m from public."${n}" x`)
    ).rows[0].m;
  return out;
}
export const newName = () => `hubtest_${crypto.randomBytes(5).toString("hex")}`;
