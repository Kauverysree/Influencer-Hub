import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { Pool } from "pg";
import { allActions, Client, mark, newName } from "./actions";
import { startApp } from "./helpers";
import { SETTINGS } from "../src/lib/config";

/*
  Two copies of the app on one PostgreSQL database and one Redis, the way a busy agency would run it.
  Needs TEST_DATABASE_URL, a PostgreSQL login that may create databases, and redis-server on this computer.
  A new database is made for these checks and thrown away afterwards.
*/
const ADMIN = process.env.TEST_DATABASE_URL,
  hasRedis = spawnSync("redis-server", ["--version"]).status === 0;
const skip = !ADMIN ? "set TEST_DATABASE_URL to run these" : !hasRedis ? "redis-server is not installed here" : false;
const PORT = 3341,
  REDIS = 6391,
  name = newName();
type App = Awaited<ReturnType<typeof startApp>>;
let one: App,
  two: App,
  pool: Pool,
  redis: ChildProcess,
  dbUrl = "";
let boss: Client, person: Client, brand: Client, nobody: Client, helper: Client;
const ids = { influencer: 0, brand: 0, stage: 0, work: 0 };

const startRedis = async () => {
  redis = spawn("redis-server", ["--port", String(REDIS), "--save", "", "--appendonly", "no"], { stdio: "ignore" });
  for (let i = 0; i < 50; i++)
    if (
      spawnSync("redis-cli", ["-p", String(REDIS), "ping"])
        .stdout?.toString()
        .includes("PONG")
    )
      return;
    else await new Promise((r) => setTimeout(r, 100));
};
const stopRedis = () =>
  new Promise<void>((done) => {
    redis.once("exit", () => done());
    redis.kill("SIGKILL");
  });
const one_ = async <T = Record<string, never>>(q: string, v: unknown[] = []) => (await pool.query(q, v)).rows[0] as T;
const website = SETTINGS.find((g) => g.key === "website")!.defaults;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

before(
  async () => {
    if (skip) return;
    const admin = new Pool({ connectionString: ADMIN });
    await admin.query(`create database ${name}`);
    await admin.end();
    const url = new URL(ADMIN!);
    url.pathname = `/${name}`;
    dbUrl = url.href;
    pool = new Pool({ connectionString: dbUrl });
    await startRedis();
    const env = { DATABASE_URL: url.href, REDIS_URL: `redis://127.0.0.1:${REDIS}`, AUTH_SECRET: "only-for-these-checks-0123456789abcdef" };
    /* both start at the same moment on an empty database, so they also race to make the tables */
    [one, two] = await Promise.all([startApp(PORT, env), startApp(PORT + 1, env)]);
    nobody = new Client(one.url, "10.0.0.9");
    const made = await nobody.press("firstSetup", { name: "Owner", email: "owner@test.in", password: "Correct-horse-77", sample: true });
    assert.ok(made.ok, made.error);
    const login = async (email: string, password: string, ip: string) => {
      const c = new Client(one.url, ip);
      assert.equal(await c.signIn(email, password), 200, email);
      return c;
    };
    boss = await login("superadmin@example.com", "Super@2026", "10.0.0.2");
    person = await login("influencer@example.com", "Influencer@2026", "10.0.0.3");
    brand = await login("brand@example.com", "Brand@2026", "10.0.0.4");
    /* an office login that may do nothing at all */
    assert.ok((await boss.press("saveRole", null, "Trainee", [])).ok);
    const role = await one_<{ id: number }>("select id from roles where name = 'Trainee'");
    const fresh = await boss.press("addLogin", { name: "Trainee", email: "trainee@test.in", roleId: role.id });
    const first = (fresh.data as { password: string }).password;
    helper = await login("trainee@test.in", first, "10.0.0.5");
    assert.ok((await helper.press("changeMyPassword", { current: first, next: "Learning-the-job-5", again: "Learning-the-job-5" })).ok);
    helper = await login("trainee@test.in", "Learning-the-job-5", "10.0.0.5");
    ids.influencer = (await one_<{ id: number }>(`select influencer_id as id from "user" where email = 'influencer@example.com'`)).id;
    ids.brand = (await one_<{ id: number }>(`select brand_id as id from "user" where email = 'brand@example.com'`)).id;
    ids.stage = (
      await one_<{ id: number }>(
        "select id from master_items where type = 'deal_stage' and meta ->> 'kind' = 'active' order by sort limit 1",
      )
    ).id;
    ids.work = (await one_<{ id: number }>("select id from master_items where type = 'work_type' order by sort limit 1")).id;
  },
  { timeout: 120_000 },
);

after(async () => {
  if (skip) return;
  await Promise.all([one?.stop(), two?.stop()]);
  redis?.kill("SIGKILL");
  await pool?.end();
  const admin = new Pool({ connectionString: ADMIN });
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.end();
});
/** A confirmed campaign with one influencer in it. */
async function campaign(price = 100_000, share = 80_000, answer = "accepted") {
  const d = await one_<{ id: number }>(
    "insert into deals (title, brand_id, stage_id, payment_due_on) values ('Race check', $1, $2, '2030-01-01') returning id",
    [ids.brand, ids.stage],
  );
  const i = await one_<{ id: number }>(
    "insert into deal_items (deal_id, influencer_id, work_type_id, brand_amount, commission_type, commission_value, commission_amount, influencer_amount, answer) values ($1,$2,$3,$4,'fixed',$5::int,$5::int,$6,$7) returning id",
    [d.id, ids.influencer, ids.work, price, price - share, share, answer],
  );
  return { deal: d.id, item: i.id };
}
const times = <T>(n: number, f: (i: number) => Promise<T>) => Promise.all(Array.from({ length: n }, (_, i) => f(i)));

/* ---------- Who may press which button ---------- */
const PUBLIC = ["firstSetup", "join", "sendEnquiry", "sendRequest", "askForPassword", "signOut"];
const EVERYONE = ["changeMyPassword", "signOutAll", "readNotifications", "whereToGo"];
const PERSON = [
  "answerDeal",
  "sendPost",
  "saveMyProfile",
  "saveMySocial",
  "removeMySocial",
  "saveMyWork",
  "removeMyWork",
  "saveMyRate",
  "removeMyRate",
  "answerRequest",
  "writeToOffice",
  "seenMessages",
];
const BRAND = ["checkPost", "saveMyBrand", "brandRequest", "replyToOffice", "withdrawRequest", "writeToOffice", "seenMessages"];
const named = () => allActions().filter((a) => /^[a-z]/.test(a.name));

test("both copies started together, made the tables once and report that they are healthy", { skip }, async () => {
  for (const app of [one, two])
    assert.deepEqual(await (await fetch(`${app.url}/api/health`)).json(), { ok: true, database: "ok", redis: "ok" });
  assert.equal((await one_<{ n: number }>("select count(*)::int as n from roles where key = 'super_admin'")).n, 1);
});
test("every button refuses everyone it is not meant for, and nothing is changed", { skip }, async () => {
  const names = named().map((a) => a.name);
  for (const n of [...PUBLIC, ...EVERYONE, ...PERSON, ...BRAND]) assert.ok(names.includes(n), `${n} is not in the build any more`);
  const start = await mark(pool);
  let tried = 0;
  for (const [who, client, may, says] of [
    ["nobody", nobody, PUBLIC, "Your session has ended"],
    ["influencer", person, [...PUBLIC, ...EVERYONE, ...PERSON], "Your login does not allow this"],
    ["brand", brand, [...PUBLIC, ...EVERYONE, ...BRAND], "Your login does not allow this"],
    ["trainee", helper, [...PUBLIC, ...EVERYONE], "Your login does not allow this"],
  ] as const)
    for (const a of named().filter((x) => !(may as readonly string[]).includes(x.name))) {
      const r = await client.send(a, [1, 1, {}, {}]);
      assert.ok(!r.ok && r.error?.startsWith(says), `${who} pressed ${a.name}: ${JSON.stringify(r)}`);
      tried++;
    }
  assert.ok(tried > 250, `only ${tried} were tried`);
  assert.deepEqual(await mark(pool), start);
});
test("nobody can reach the work, requests or messages of someone else by changing a number", { skip }, async () => {
  const others = {
    item: (await one_<{ id: number }>("select id from deal_items where influencer_id <> $1 limit 1", [ids.influencer])).id,
    work: (await one_<{ id: number }>("select id from works where influencer_id <> $1 limit 1", [ids.influencer])).id,
    social: (await one_<{ id: number }>("select id from influencer_profiles where influencer_id <> $1 limit 1", [ids.influencer])).id,
    request: (
      await one_<{ id: number }>(
        "select id from requests where brand_id is distinct from $1 and influencer_id is distinct from $2 limit 1",
        [ids.brand, ids.influencer],
      )
    ).id,
    post: (
      await one_<{ id: number }>("select i.id from deal_items i join deals d on d.id = i.deal_id where d.brand_id <> $1 limit 1", [
        ids.brand,
      ])
    ).id,
  };
  await pool.query("insert into messages (brand_id, from_office, author, body) values ($1, true, 'Office', 'Only for the brand')", [
    ids.brand,
  ]);
  const start = await mark(pool);
  await person.press("answerDeal", others.item, "accepted");
  await person.press("sendPost", others.item, { postUrl: "https://example.com/post" });
  await person.press("removeMyWork", others.work);
  await person.press("saveMyWork", others.work, { title: "Mine now" });
  await person.press("removeMySocial", others.social);
  await person.press("answerRequest", others.request, true);
  await person.press("seenMessages", { influencerId: ids.influencer, brandId: ids.brand });
  await brand.press("withdrawRequest", others.request);
  await brand.press("replyToOffice", others.request, { reply: "Hello" });
  await brand.press("checkPost", others.post, true);
  const now = await mark(pool);
  for (const k of ["deal_items", "works", "influencer_profiles", "requests"]) assert.equal(now[k], start[k], `${k} was changed`);
  assert.equal(
    (await one_<{ n: number }>("select count(*)::int as n from messages where body = 'Only for the brand' and read_at is not null")).n,
    0,
    "an influencer marked a brand's message as read",
  );
});
test("nonsense from the browser is refused politely and never breaks the server", { skip }, async () => {
  const LEAVE = [
    "signOut",
    "signOutAll",
    "clearSampleData",
    "readNotifications",
    "whereToGo",
    "firstSetup",
    "join",
    "sendEnquiry",
    "sendRequest",
    "askForPassword",
  ];
  const junk: unknown[][] = [
    [],
    [null],
    [-1, -1, {}],
    ["1; drop table deals", "x", { name: "x" }],
    [{ $gt: 0 }, [], null],
    [1e99, 1e99, {}],
    [999999, 999999, {}, {}],
  ];
  const broken: string[] = [];
  for (const a of named().filter((x) => !LEAVE.includes(x.name)))
    for (const args of junk) {
      const who = PERSON.includes(a.name) && !["writeToOffice"].includes(a.name) ? person : BRAND.includes(a.name) ? brand : boss;
      const r = await who.send(a, args);
      if (r.status !== 200 || /Something went wrong|no answer/.test(r.error ?? ""))
        broken.push(`${a.name}(${JSON.stringify(args)}) ${r.status} ${r.error}`);
    }
  assert.deepEqual(broken, []);
});

/* ---------- Two people at the same moment ---------- */
test("the same payment pressed 20 times on two copies is recorded once", { skip }, async () => {
  const { deal } = await campaign(),
    second = boss.on(two.url),
    money = { amount: "1000", paidOn: "2026-01-05" };
  const got = await times(20, (i) => (i % 2 ? second : boss).press("addPayment", deal, "in", null, money));
  assert.equal(got.filter((r) => r.ok).length, 1, JSON.stringify(got.map((r) => r.error ?? "ok")));
  const out = await times(10, (i) =>
    (i % 2 ? second : boss).press("addPayment", deal, "out", ids.influencer, { amount: "500", paidOn: "2026-01-05" }),
  );
  assert.equal(out.filter((r) => r.ok).length, 1);
  assert.deepEqual(
    await one_(
      "select sum(amount) filter (where direction = 'in')::int as got, sum(amount) filter (where direction = 'out')::int as paid from payments where deal_id = $1",
      [deal],
    ),
    { got: 100_000, paid: 50_000 },
  );
});
test("yes and no pressed together: only the first answer counts", { skip }, async () => {
  const { item } = await campaign(100_000, 80_000, "offered"),
    second = person.on(two.url);
  const got = await times(12, (i) => (i % 2 ? second : person).press("answerDeal", item, i % 3 ? "accepted" : "declined"));
  assert.equal(got.filter((r) => r.ok).length, 1, JSON.stringify(got.map((r) => r.error ?? "ok")));
});
test("an approved post stays approved when the influencer sends a new link at that moment", { skip }, async () => {
  for (let i = 0; i < 6; i++) {
    const { deal, item } = await campaign();
    assert.ok((await person.press("sendPost", item, { postUrl: "https://example.com/first" })).ok);
    await Promise.all([
      boss.press("savePost", deal, item, { postUrl: "https://example.com/first", postStatus: "approved" }),
      person.on(two.url).press("sendPost", item, { postUrl: "https://example.com/second" }),
    ]);
    assert.equal((await one_<{ s: string }>("select post_status as s from deal_items where id = $1", [item])).s, "approved");
  }
});
test("the brand of a campaign cannot be swapped while its first payment is being saved", { skip }, async () => {
  const other = (await one_<{ id: number }>("select id from brands where id <> $1 and status = 'active' limit 1", [ids.brand])).id;
  for (let i = 0; i < 6; i++) {
    const { deal } = await campaign();
    const [pay, move] = await Promise.all([
      boss.press("addPayment", deal, "in", null, { amount: "100", paidOn: "2026-01-05" }),
      boss.on(two.url).press("saveDeal", deal, { title: "Race check", brandId: other, stageId: ids.stage, paymentDueOn: "2030-01-01" }),
    ]);
    assert.ok(pay.ok || move.ok);
    /* either the brand changed first and then the new brand paid, or the payment came first and the change was refused */
    const last = await one_<{ brand: number; paid: number }>(
      "select d.brand_id as brand, (select count(*)::int from payments p where p.deal_id = d.id) as paid from deals d where d.id = $1",
      [deal],
    );
    if (!move.ok) assert.equal(last.brand, ids.brand);
  }
});

/* ---------- Redis: one memory for both copies ---------- */
test("a change on one copy shows on the other at once", { skip }, async () => {
  const other = new Client(two.url);
  for (const line of ["First words", "Second words", "Third words"]) {
    await other.get("/");
    const r = await boss.press("saveSettings", "website", { ...website, brandLine: line });
    assert.ok(r.ok, r.error);
    assert.match(await (await other.get("/")).text(), new RegExp(line));
  }
});
test("ten wrong passwords pause a login, however many come at once and on whichever copy", { skip }, async () => {
  const tries = await times(60, (i) => new Client(i % 2 ? one.url : two.url, `10.1.0.${i}`).signIn("admin@example.com", `wrong-${i}`));
  assert.equal(tries.filter((s) => s === 401).length, 10, JSON.stringify(tries));
  assert.equal(tries.filter((s) => s === 429).length, 50);
});
test("someone guessing cannot lock out a person who signed in on this device before", { skip }, async () => {
  const mine = new Client(one.url, "10.2.0.1");
  assert.equal(await mine.signIn("brand@example.com", "Brand@2026"), 200);
  for (let i = 0; i < 12; i++) await new Client(one.url, `10.2.1.${i}`).signIn("brand@example.com", "guess");
  assert.equal(await new Client(two.url, "10.2.2.1").signIn("brand@example.com", "Brand@2026"), 429, "a new device has to wait");
  assert.equal(await mine.on(two.url).signIn("brand@example.com", "Brand@2026"), 200, "the known device gets in");
  let last = 0;
  for (let i = 0; i < 12; i++) last = await mine.signIn("brand@example.com", "guess");
  assert.equal(last, 429, "a known device is limited too");
});
test("when Redis stops, both copies keep working and saving; when it is back, they use it again", { skip }, async () => {
  await stopRedis();
  await wait(300);
  for (const app of [one, two]) {
    assert.equal((await fetch(app.url)).status, 200);
    assert.deepEqual(await (await fetch(`${app.url}/api/health`)).json(), { ok: true, database: "ok", redis: "down" });
  }
  assert.ok((await boss.press("saveMasterType", { name: "Made without Redis" })).ok);
  assert.ok((await boss.press("saveSettings", "website", { ...website, brandLine: "Words while away" })).ok);
  assert.match(await (await fetch(one.url)).text(), /Words while away/);
  await wait(5500);
  assert.match(await (await fetch(two.url)).text(), /Words while away/, "the other copy shows an old page for more than five seconds");
  const tries = await times(16, (i) => new Client(one.url, `10.3.0.${i}`).signIn("nobody@example.com", "wrong"));
  assert.ok(tries.filter((s) => s === 401).length <= 10, "the limit is gone without Redis");
  await startRedis();
  for (let i = 0; i < 40 && (await (await fetch(`${two.url}/api/health`)).json()).redis !== "ok"; i++) await wait(250);
  assert.equal((await (await fetch(`${two.url}/api/health`)).json()).redis, "ok");
  assert.ok((await boss.press("saveSettings", "website", { ...website, brandLine: "Words after the break" })).ok);
  for (const app of [one, two]) assert.match(await (await fetch(app.url)).text(), /Words after the break/);
});

/* ---------- The database goes away ---------- */
test("broken database connections heal by themselves, and the log holds no personal details", { skip }, async () => {
  await pool.query(
    "select pg_terminate_backend(pid) from pg_stat_activity where application_name = 'influencer-hub' and pid <> pg_backend_pid()",
  );
  await wait(300);
  for (const app of [one, two]) {
    let ok = false;
    for (let i = 0; i < 10 && !ok; i++) ok = (await fetch(`${app.url}/api/health`)).status === 200;
    assert.ok(ok);
  }
  assert.equal((await boss.get("/admin")).status, 200);
  for (const app of [one, two]) assert.doesNotMatch(app.log(), /Super@2026|Brand@2026|superadmin@example\.com|98[0-9]{8}/);
});
test("files: only real pictures, not too large, only when signed in", { skip }, async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100)]);
  assert.equal((await nobody.post("/api/upload", png)).status, 401);
  assert.equal((await person.post("/api/upload", "<script>alert(1)</script>")).status, 415);
  assert.equal((await person.post("/api/upload", Buffer.alloc(7 * 1024 * 1024, 1))).status, 413);
  const r = await person.post("/api/upload", png),
    { url } = (await r.json()) as { url: string };
  assert.equal(r.status, 200);
  assert.equal((await nobody.get(url)).headers.get("content-type"), "image/png");
  for (const bad of ["/files/..%2f..%2fsecret.txt", "/files/secret.txt", "/files/%00.png"])
    assert.equal((await nobody.get(bad)).status, 404, bad);
});
test("downloads follow the same permissions as the screens", { skip }, async () => {
  for (const what of ["influencers", "brands", "requests", "campaigns", "payments"]) {
    assert.equal((await boss.get(`/api/export/${what}`)).status, 200, what);
    for (const c of [nobody, person, brand, helper]) assert.equal((await c.get(`/api/export/${what}`)).status, 403, what);
  }
  assert.equal((await boss.get("/api/export/users")).status, 404);
});
test("the nightly clean-up removes only what is old and unused, and only one copy does it", { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hub-clean-")),
    uploads = path.join(dir, "uploads");
  fs.mkdirSync(uploads);
  for (const f of ["used.webp", "unused.webp", "new.webp"]) fs.writeFileSync(path.join(uploads, f), "x");
  await pool.query(
    "insert into files (name, owner, created_at) values ('used.webp', 'x', now() - interval '9 days'), ('unused.webp', 'x', now() - interval '9 days'), ('new.webp', 'x', now())",
  );
  await pool.query("update influencers set photo = '/files/used.webp' where id = $1", [ids.influencer]);
  await pool.query("insert into attempts (key, at) values ('old', now() - interval '3 days'), ('new', now())");
  const user = (await one_<{ id: string }>(`select id from "user" where email = 'owner@test.in'`)).id;
  await pool.query(
    "insert into notifications (user_id, title, read, created_at) values ($1, 'old and read', true, now() - interval '200 days'), ($1, 'old, not read', false, now() - interval '200 days')",
    [user],
  );
  await pool.query("delete from settings where key = 'housekeeping'");
  const start = await mark(pool);
  Object.assign(process.env, { DATABASE_URL: dbUrl, DATA_DIR: dir });
  const { housekeeping } = await import("../src/lib/housekeeping");
  await Promise.all([housekeeping(), housekeeping(), housekeeping()]);
  assert.deepEqual(fs.readdirSync(uploads).sort(), ["new.webp", "used.webp"]);
  assert.equal((await one_<{ n: number }>("select count(*)::int as n from attempts where key in ('old', 'new')")).n, 1);
  assert.deepEqual((await pool.query("select title from notifications where title like 'old%' order by title")).rows, [
    { title: "old, not read" },
  ]);
  const now = await mark(pool);
  for (const k of Object.keys(start).filter((x) => !["files", "notifications", "settings"].includes(x)))
    assert.equal(now[k], start[k], `${k} was changed`);
  fs.writeFileSync(path.join(uploads, "again.webp"), "x");
  await pool.query("insert into files (name, owner, created_at) values ('again.webp', 'x', now() - interval '9 days')");
  await housekeeping();
  assert.ok(fs.existsSync(path.join(uploads, "again.webp")), "it ran twice in one day");
  fs.rmSync(dir, { recursive: true, force: true });
});
