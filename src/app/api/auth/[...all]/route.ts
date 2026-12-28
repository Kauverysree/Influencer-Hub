import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { ensureReady } from "@/db";
import { deviceNote, knownDevice } from "@/lib/device";
import { allowed, forget, signInKey, visitorIp } from "@/lib/limits";

const h = toNextJsHandler(auth);
const no = (status: number, message: string) => Response.json({ message }, { status });

/** Passes on only the address our own web server saw, never one the visitor made up. */
function clean(r: Request, body?: string) {
  const headers = new Headers(r.headers),
    ip = visitorIp(r.headers);
  if (ip === "local") headers.delete("x-forwarded-for");
  else headers.set("x-forwarded-for", ip);
  return new Request(r.url, { method: r.method, headers, body });
}
export const GET = async (r: Request) => {
  await ensureReady();
  return h.GET(clean(r));
};
export const POST = async (r: Request) => {
  await ensureReady();
  const body = await r.text();
  if (body.length > 20000) return no(413, "Too long.");
  if (!new URL(r.url).pathname.includes("/sign-in")) return h.POST(clean(r, body));
  /* Ten wrong passwords for one email pause that login for 15 minutes, wherever the tries come from. */
  let email: unknown;
  try {
    email = JSON.parse(body).email;
  } catch {
    /* handled below */
  }
  if (typeof email !== "string" || !r.headers.get("content-type")?.includes("application/json"))
    return no(400, "Send an email and a password.");
  const device = knownDevice(r.headers, email),
    key = signInKey(email) + (device ? `:${device}` : "");
  if (!(await allowed(key, 10, 15))) return no(429, "Too many wrong tries for this login. Wait 15 minutes, then try again.");
  const answer = await h.POST(clean(r, body));
  if (!answer.ok) return answer;
  await forget(key);
  const headers = new Headers(answer.headers);
  headers.append("set-cookie", deviceNote(email, !!process.env.APP_URL?.startsWith("https://")));
  return new Response(answer.body, { status: answer.status, headers });
};
