import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";

/** Starts the built app with its own empty data folder, so your real data is never touched. */
export async function startApp(port: number, env: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hub-test-"));
  const clean = { ...process.env };
  for (const k of ["DATABASE_URL", "APP_URL", "SETUP_CODE", "AUTH_SECRET"]) delete clean[k];
  const app: ChildProcess = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
    env: { ...clean, DATA_DIR: dir, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  app.stdout!.on("data", (x) => (log += x));
  app.stderr!.on("data", (x) => (log += x));
  const url = `http://localhost:${port}`;
  for (let i = 0; ; i++) {
    if (
      await fetch(`${url}/login`).then(
        (r) => r.status < 500,
        () => false,
      )
    )
      break;
    if (i > 80) throw new Error(`The app did not start. Run "npm run build" first.\n${log}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  return {
    url,
    log: () => log,
    stop: async () => {
      app.kill();
      await new Promise((r) => setTimeout(r, 600));
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
/** Uses the Chrome or Edge that is already on this computer. */
export async function openBrowser(): Promise<Browser> {
  const tries = [
    process.env.CHROME_PATH && { executablePath: process.env.CHROME_PATH },
    { channel: "chrome" },
    { channel: "msedge" },
  ].filter(Boolean) as { channel?: string; executablePath?: string }[];
  for (const t of tries)
    try {
      return await chromium.launch({ ...t, args: process.platform === "linux" ? ["--no-sandbox"] : [] });
    } catch {
      /* try the next one */
    }
  throw new Error("These checks need Google Chrome or Microsoft Edge on this computer.");
}
/** The 6 digits an authenticator app would show. */
export function phoneCode(secret: string, at = Date.now()) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
    bits = [...secret.replace(/[\s=]/g, "")].map((c) => abc.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))),
    count = Buffer.alloc(8);
  count.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = crypto.createHmac("sha1", key).update(count).digest(),
    o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
export const DIALOG = "dialog[open]";
export async function go(p: Page, url: string) {
  const r = await p.goto(url);
  await p.waitForLoadState("networkidle");
  return r!;
}
export async function says(p: Page, text: string) {
  try {
    await p.getByText(text).first().waitFor({ timeout: 8000 });
    return true;
  } catch {
    return false;
  }
}
export async function signIn(p: Page, base: string, email: string, password: string) {
  await p.goto(`${base}/login`);
  await p.fill("#email", email);
  await p.fill("#password", password);
  await p.click("form button[type=submit]");
  await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 });
  await p.waitForLoadState("networkidle");
}
/** Remembers the next save a page sends, so it can be sent again as someone else. */
export async function nextSave(p: Page, doIt: () => Promise<unknown>, stopIt = false) {
  let hit: { url: string; headers: Record<string, string>; data: Buffer | null } | null = null;
  await p.route("**/*", async (r) => {
    const q = r.request();
    if (q.method() === "POST" && q.headers()["next-action"] && !hit) {
      const h = q.headers();
      hit = {
        url: q.url(),
        headers: Object.fromEntries(
          Object.entries(h).filter(([k]) => ["next-action", "next-router-state-tree", "content-type", "accept"].includes(k)),
        ),
        data: q.postDataBuffer(),
      };
      if (stopIt) return r.abort();
    }
    return r.continue();
  });
  await doIt();
  await p.waitForTimeout(700);
  await p.unroute("**/*");
  if (!hit) throw new Error("Nothing was saved.");
  return hit as { url: string; headers: Record<string, string>; data: Buffer | null };
}
