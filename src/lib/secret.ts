import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "@/db";

let kept = "";
/** The secret that protects logins. Online it comes from AUTH_SECRET; on a laptop the app makes one and keeps it in the data folder. */
export function secret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.NEXT_PHASE === "phase-production-build") return "only-used-while-building-the-app-000000";
  if (kept) return kept;
  const file = path.join(/*turbopackIgnore: true*/ dataDir, "secret.txt");
  if (!fs.existsSync(file)) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file, crypto.randomBytes(48).toString("hex"), { mode: 0o600 });
  }
  return (kept = fs.readFileSync(file, "utf8").trim());
}
