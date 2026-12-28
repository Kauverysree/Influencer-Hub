/*
  One line of JSON for every problem, so any log tool can read it.
  A failed database query carries the values it was called with: names, phone numbers, password hashes. Those are never
  written down. Only the shape of the query and the reason are.
*/
type Level = "info" | "warn" | "error";
type Told = { message: string; code?: string; query?: string; digest?: string; stack?: string };

export function describe(e: unknown): Told {
  if (!(e instanceof Error)) return { message: String(e).slice(0, 500) };
  const x = e as Error & { code?: string; query?: string; digest?: string; cause?: unknown };
  if (typeof x.query === "string") {
    const why = x.cause instanceof Error ? (x.cause as Error & { code?: string }) : undefined;
    return { message: `Database query failed: ${why?.message ?? "no reason given"}`, code: why?.code, query: x.query.slice(0, 300) };
  }
  return {
    message: x.message,
    code: x.code,
    digest: x.digest,
    stack: x.stack
      ?.split("\n")
      .slice(1, 6)
      .map((l) => l.trim())
      .join(" | "),
  };
}
export function report(level: Level, event: string, more: Record<string, unknown> = {}) {
  const line = JSON.stringify({ at: new Date().toISOString(), level, event, ...more });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
export const reportError = (event: string, e: unknown, more: Record<string, unknown> = {}) =>
  report("error", event, { ...more, ...describe(e) });
