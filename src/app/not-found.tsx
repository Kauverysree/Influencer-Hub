import Link from "next/link";
export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 py-24">
      <h1 className="title text-3xl text-[#4f4863]">This page is not here</h1>
      <p className="mt-3 text-soft">The link may be old, or the page may have been hidden or removed.</p>
      <Link href="/" className="btn btn-main mt-6">
        Go to the home page
      </Link>
    </main>
  );
}
