import { NextResponse, type NextRequest } from "next/server";

/**
 * Tells the browser to run only scripts that came with this very page. If someone ever managed to sneak a script
 * into a text on the screen, the browser would refuse to run it.
 */
export function proxy(req: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64"),
    online = !!process.env.APP_URL?.startsWith("https://");
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(online ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("Content-Security-Policy", policy);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", policy);
  if (online) res.headers.set("Strict-Transport-Security", "max-age=31536000");
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|files/|favicon.ico).*)"] };
