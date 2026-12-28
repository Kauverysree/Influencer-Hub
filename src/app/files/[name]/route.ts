import fs from "node:fs/promises";
import path from "node:path";
import { dataDir } from "@/db";
import { FILE_URL } from "@/lib/fields";

const TYPES: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", png: "image/png" };
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!FILE_URL.test(`/files/${name}`)) return new Response("Not found", { status: 404 });
  try {
    const file = await fs.readFile(path.join(/*turbopackIgnore: true*/ dataDir, "uploads", name));
    return new Response(new Uint8Array(file), {
      headers: { "Content-Type": TYPES[name.split(".").pop()!], "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
