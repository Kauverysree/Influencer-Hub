"use client";
import { useEffect } from "react";

const AGAIN = "hub-reloaded";
/** Shown when a page breaks. The reference is also in the server's log, so the developer can find the reason. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  /* After an update, a tab that was still open asks for files that are gone. Loading the page once more brings the new ones. */
  const old =
    error.name === "ChunkLoadError" ||
    /load(ing)? (css )?chunk|dynamically imported module|failed to find server action/i.test(error.message);
  useEffect(() => {
    if (!old) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(AGAIN) ?? 0) < 30_000) return;
      sessionStorage.setItem(AGAIN, String(Date.now()));
      location.reload();
    } catch {
      /* a browser that stores nothing still has the button */
    }
  }, [old]);
  return (
    <main className="mx-auto max-w-xl px-5 py-24">
      <h1 className="title text-3xl text-[#4f4863]">This page could not load</h1>
      <p className="mt-3 text-soft">Your data is safe. Try again, and if it keeps happening, tell us what you were doing.</p>
      {error.digest && (
        <p className="mt-2 text-soft">
          Reference for support: <span className="num">{error.digest}</span>
        </p>
      )}
      <button className="btn btn-main mt-6" onClick={() => (old ? location.reload() : reset())}>
        Try again
      </button>
    </main>
  );
}
