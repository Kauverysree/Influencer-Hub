import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { dataDir, db, schema } from "@/db";
import { allowed } from "@/lib/limits";
import { getMe } from "@/lib/session";

const MAX = 6 * 1024 * 1024;
/** Photos one influencer or brand may keep here. The office has no such limit. */
const MOST = 300;
/* Look at the file itself, not its name, so nothing except a real picture is stored. */
function kind(b: Buffer) {
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  return null;
}
/** Stops reading as soon as the file is too large, whatever size the sender claimed. */
async function readUpTo(req: Request, max: number) {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of (req.body ?? []) as AsyncIterable<Uint8Array>) {
    size += part.length;
    if (size > max) return null;
    parts.push(part);
  }
  return Buffer.concat(parts);
}
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return Response.json({ error: "Please sign in again." }, { status: 401 });
  if (me.todo) return Response.json({ error: "Finish setting up your login first." }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX)
    return Response.json({ error: "This photo is too large. Keep it under 6 MB." }, { status: 413 });
  if (!(await allowed(`upload:${me.id}`, 60, 60)))
    return Response.json({ error: "That is a lot of photos in one hour. Please continue a little later." }, { status: 429 });
  if (me.portal !== "admin" && (await db.$count(schema.files, eq(schema.files.owner, me.id))) >= MOST)
    return Response.json({ error: "You have reached the most photos one login can keep. Please call us." }, { status: 409 });
  const body = await readUpTo(req, MAX);
  if (!body) return Response.json({ error: "This photo is too large. Keep it under 6 MB." }, { status: 413 });
  const ext = kind(body);
  if (!ext) return Response.json({ error: "Only JPG, PNG and WebP photos can be uploaded." }, { status: 415 });
  const name = `${crypto.randomUUID()}.${ext}`,
    dir = path.join(/*turbopackIgnore: true*/ dataDir, "uploads");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(/*turbopackIgnore: true*/ dir, name), body);
  await db.insert(schema.files).values({ name, owner: me.id });
  return Response.json({ url: `/files/${name}` });
}
