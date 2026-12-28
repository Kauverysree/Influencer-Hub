import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { secret } from "./secret";

/*
  Ten wrong passwords pause a login, wherever they come from. On its own that would let a stranger lock the super admin
  out all day. So a phone or computer that has signed in before carries a signed note, and its tries are counted apart:
  a stranger can still pause the login for strangers, but not for the person who owns it.
*/
const NAME = "hub.device",
  DAYS = 180;
const sign = (id: string, email: string) =>
  createHmac("sha256", secret()).update(`device:${id}:${email.trim().toLowerCase()}`).digest("base64url");

/** The number of this device, when it really signed in to this login before. */
export function knownDevice(headers: Headers, email: string) {
  const note = headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${NAME}=`))
    ?.slice(NAME.length + 1);
  const [id, mark] = note?.split(".") ?? [];
  if (!id || !mark) return null;
  const a = Buffer.from(mark),
    b = Buffer.from(sign(id, email));
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}
export function deviceNote(email: string, secure: boolean) {
  const id = randomBytes(12).toString("base64url");
  return `${NAME}=${id}.${sign(id, email)}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure ? "; Secure" : ""}`;
}
