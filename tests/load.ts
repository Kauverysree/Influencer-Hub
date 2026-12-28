import { Client } from "./actions";

/*
  People using the app: everyone opens a page, reads it for a while, then opens the next one. The office also saves something now and then.
    npm run test:load -- http://localhost:3000[,http://localhost:3001] 100 60
  Only for a test copy with the sample data: it signs in with the test logins and changes a remark.
*/
const [copies = "http://localhost:3000", people = "100", seconds = "60", pause = "5"] = process.argv.slice(2);
const bases = copies.split(","),
  end = Date.now() + Number(seconds) * 1000;
const KINDS = [
  { share: 0.6, login: null, pages: ["/", "/influencers", "/for-brands", "/instagram-influencers", "/campaigns", "/contact"] },
  {
    share: 0.2,
    login: ["influencer@example.com", "Influencer@2026"],
    pages: ["/creator", "/creator/deals", "/creator/earnings", "/creator/messages"],
  },
  {
    share: 0.15,
    login: ["brand@example.com", "Brand@2026"],
    pages: ["/partner", "/partner/influencers", "/partner/deals", "/partner/requests"],
  },
  {
    share: 0.05,
    login: ["superadmin@example.com", "Super@2026"],
    pages: ["/admin", "/admin/requests", "/admin/deals", "/admin/influencers", "/admin/payments", "/admin/messages"],
  },
] as const;
const took: Record<string, number[]> = {};
let failed = 0,
  saves = 0;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function person(i: number) {
  let at = (i + 0.5) / Number(people);
  const kind = KINDS.find((k) => (at -= k.share) < 0) ?? KINDS[0];
  await wait(Math.random() * Number(pause) * 1000);
  const c = new Client(bases[i % bases.length], `10.9.${i >> 8}.${i & 255}`);
  if (kind.login) await signIn(c, kind.login);
  for (let n = i; Date.now() < end; n++) {
    const page = kind.pages[n % kind.pages.length],
      start = performance.now();
    const r = await c.get(page).catch(() => null);
    if (r) await r.arrayBuffer();
    if (r?.status !== 200) failed++;
    else (took[page] ??= []).push(performance.now() - start);
    if (page === "/admin/requests" && n % 2) {
      const s = await c.press("saveRemark", 1, { notes: `Load check ${n}` });
      if (s.ok) saves++;
      else failed++;
    }
    await wait((0.5 + Math.random()) * Number(pause) * 1000);
  }
}
/** Everyone of one kind shares one session, so the check measures pages and not password hashing. */
const sessions = new Map<string, Promise<Client>>();
async function signIn(c: Client, [email, password]: readonly [string, string]) {
  const first =
    sessions.get(email) ??
    (async () => {
      const x = new Client(bases[0]);
      if ((await x.signIn(email, password)) !== 200) throw new Error(`${email} cannot sign in`);
      return x;
    })();
  sessions.set(email, first);
  c.share(await first);
}
const at = (l: number[], p: number) => Math.round(l[Math.min(l.length - 1, Math.floor(l.length * p))] ?? 0);
async function main() {
  await Promise.all(Array.from({ length: Number(people) }, (_, i) => person(i)));
  const all = Object.values(took)
    .flat()
    .sort((a, b) => a - b);
  console.table(
    Object.fromEntries(
      Object.entries(took).map(([k, l]) => [
        k,
        {
          opened: l.length,
          "half within ms": at(
            l.sort((a, b) => a - b),
            0.5,
          ),
          "95% within ms": at(l, 0.95),
        },
      ]),
    ),
  );
  console.log(
    JSON.stringify({
      people: Number(people),
      copies: bases.length,
      pages: all.length,
      perSecond: Math.round(all.length / Number(seconds)),
      p50: at(all, 0.5),
      p95: at(all, 0.95),
      p99: at(all, 0.99),
      saves,
      failed,
    }),
  );
}
main();
