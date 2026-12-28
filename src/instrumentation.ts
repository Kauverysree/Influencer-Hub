import type { Instrumentation } from "next";

/** Runs once when the app starts, before the first visitor. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const [{ openRedis }, { housekeeping }] = await Promise.all([import("./lib/redis"), import("./lib/housekeeping")]);
  openRedis();
  if (process.env.DATABASE_URL && !process.env.AUTH_SECRET) {
    const { report } = await import("./lib/logger");
    report("warn", "settings", {
      message:
        "AUTH_SECRET is empty, so this copy made its own. Set the same one for every copy of the app, or people are signed out when another copy answers.",
    });
  }
  setTimeout(housekeeping, 60_000).unref();
  setInterval(housekeeping, 6 * 36e5).unref();
}
/** Every error on the server ends up in the log, with the page it happened on. */
export const onRequestError: Instrumentation.onRequestError = async (e, request, context) => {
  const { reportError } = await import("./lib/logger");
  reportError("request", e, {
    method: request.method,
    path: request.path.split("?")[0],
    route: context.routePath,
    kind: context.routeType,
  });
};
