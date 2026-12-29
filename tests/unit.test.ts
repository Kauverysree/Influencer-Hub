import assert from "node:assert/strict";
import { test } from "node:test";
import { billable, dealTotals, splitLine } from "../src/lib/money";
import { parseFields } from "../src/lib/fields";
import { deviceNote, knownDevice } from "../src/lib/device";
import { addDays, day, dayOf, fullLogin, monthName, rupees, whatsappLink } from "../src/lib/format";
import { entryId } from "../src/lib/guards";
import { describe } from "../src/lib/logger";
import { inkOf, readable } from "../src/lib/colors";
import { passwordProblem } from "../src/lib/passwords";
import { brandPayState, canStep, contactIn, payoutState, REQUEST_FLOW, requestGroup, SEEN_BY_INFLUENCER } from "../src/lib/flow";
import { perSlot, readPeriod, slots } from "../src/lib/metrics";

const item = (influencerId: number, brandAmount: number, type: string, value: number, answer = "accepted") => ({
  influencerId,
  brandAmount,
  answer,
  ...splitLine(brandAmount, type, value),
});

test("commission: percent, fixed, odd paise and limits", () => {
  assert.deepEqual(splitLine(5000000, "percent", 20), { commissionAmount: 1000000, influencerAmount: 4000000 });
  assert.deepEqual(splitLine(5000000, "fixed", 750000), { commissionAmount: 750000, influencerAmount: 4250000 });
  for (const [a, p] of [
    [3333333, 17.5],
    [101, 33.3],
    [1, 50],
  ]) {
    const s = splitLine(a, "percent", p);
    assert.equal(s.commissionAmount + s.influencerAmount, a);
  }
  assert.equal(splitLine(1000, "fixed", 5000).influencerAmount, 0);
  assert.equal(splitLine(1000, "percent", -5).commissionAmount, 0);
});
test("deal totals: part payments, money given back, declined work", () => {
  const items = [item(1, 5000000, "percent", 20), item(2, 3000000, "fixed", 500000), item(3, 9900000, "percent", 20, "declined")];
  const t = dealTotals(items, [
    { direction: "in", influencerId: null, amount: 5000000 },
    { direction: "back", influencerId: null, amount: 1000000 },
    { direction: "out", influencerId: 1, amount: 2000000 },
  ]);
  assert.equal(billable(items).length, 2);
  assert.equal(t.total, 8000000);
  assert.equal(t.commission, 1500000);
  assert.equal(t.influencerTotal, 6500000);
  assert.equal(t.received, 4000000);
  assert.equal(t.toCollect, 4000000);
  assert.equal(t.paidOut, 2000000);
  assert.equal(t.toPay, 4500000);
  assert.deepEqual(t.byInfluencer, [
    { influencerId: 1, due: 4000000, paid: 2000000, balance: 2000000 },
    { influencerId: 2, due: 2500000, paid: 0, balance: 2500000 },
  ]);
  assert.equal(t.commission + t.influencerTotal, t.total);
});
test("weak passwords are refused", () => {
  for (const p of ["short", "password", "Password", "password123!", "12345678", "aaaaaaaa", "abababab", "qwerty123"])
    assert.notEqual(passwordProblem(p), "", p);
  assert.notEqual(passwordProblem("Meera2026", { name: "Meera Sundar" }), "");
  assert.notEqual(passwordProblem("tiny-boat", { office: true }), "");
  assert.equal(passwordProblem("tiny-boat"), "");
  assert.equal(passwordProblem("seven quiet mango trees", { office: true, name: "Suren", email: "suren@example.com" }), "");
});
test("form checks refuse bad input", () => {
  const f = (type: any, more = {}) => [{ name: "x", label: "X", type, ...more }];
  assert.throws(() => parseFields(f("url"), { x: "javascript:alert(1)" }));
  assert.throws(() => parseFields(f("image"), { x: "https://evil.example/x.png" }));
  assert.throws(() => parseFields(f("money"), { x: "-5" }));
  assert.throws(() => parseFields(f("text", { required: true }), { x: "   " }));
  assert.throws(() => parseFields(f("select", { options: [{ value: 1, label: "a" }] }), { x: "2" }));
  assert.throws(() => parseFields(f("date"), { x: "2026-13-45" }));
  assert.equal(parseFields(f("url"), { x: "instagram.com/abc" }).x, "https://instagram.com/abc");
  assert.equal(parseFields(f("money"), { x: "1,25,000.50" }).x, 12500050);
  assert.deepEqual(parseFields(f("text"), { x: "ok", isSuper: true }), { x: "ok" });
});
test("formatting", () => {
  assert.equal(rupees(12500050), "₹1,25,000.50");
  assert.equal(addDays("2026-12-25", 10), "2027-01-04");
  assert.equal(whatsappLink("98765 43210"), "https://wa.me/919876543210");
  assert.equal(whatsappLink("00000 00010"), "");
  assert.equal(readable("#F5B61A"), "#171826");
  assert.equal(readable("#0B5563"), "#FFFFFF");
  assert.notEqual(inkOf("#F5B61A"), "#F5B61A");
});
test("requests: only the listed steps are possible, and an influencer sees nothing before approval", () => {
  assert.ok(
    canStep("approve", "new") &&
      canStep("ask", "new") &&
      canStep("reply", "info") &&
      canStep("accept", "approved") &&
      canStep("campaign", "accepted") &&
      canStep("reopen", "declined"),
  );
  for (const [step, state] of [
    ["accept", "new"],
    ["accept", "info"],
    ["accept", "rejected"],
    ["campaign", "approved"],
    ["campaign", "declined"],
    ["withdraw", "approved"],
    ["approve", "accepted"],
    ["approve", "campaign"],
    ["reject", "campaign"],
    ["reply", "new"],
  ] as const)
    assert.equal(canStep(step, state), false, `${step} from ${state}`);
  for (const s of ["new", "info", "rejected", "withdrawn"]) assert.equal(SEEN_BY_INFLUENCER.includes(s as never), false);
  assert.equal(REQUEST_FLOW.approve.by, "office");
  assert.equal(REQUEST_FLOW.accept.by, "influencer");
  assert.equal(requestGroup("info"), "pending");
  assert.equal(requestGroup("declined"), "approved");
});
test("payment status always follows from the records and the date", () => {
  const at = (x: Partial<Parameters<typeof payoutState>[0]>) =>
    payoutState({ step: "processing", due: 1000, paid: 0, dueOn: "2026-12-31", today: "2026-12-25", cancelled: false, ...x });
  assert.equal(at({}), "processing");
  assert.equal(at({ paid: 400 }), "partial");
  assert.equal(at({ paid: 1000 }), "paid");
  assert.equal(at({ today: "2027-01-01" }), "overdue");
  assert.equal(at({ today: "2027-01-01", paid: 1000 }), "paid");
  assert.equal(at({ cancelled: true }), "cancelled");
  assert.equal(at({ cancelled: true, paid: 1000 }), "paid");
  assert.equal(at({ step: "paid" }), "not_initiated");
  assert.equal(at({ step: "nonsense" }), "not_initiated");
  assert.equal(at({ due: 0, dueOn: "2020-01-01" }), "processing");
  const b = (x: Partial<Parameters<typeof brandPayState>[0]>) =>
    brandPayState({ price: 1000, received: 0, dueOn: "2026-12-31", today: "2026-12-25", live: true, cancelled: false, ...x });
  assert.equal(b({}), "pending");
  assert.equal(b({ received: 10 }), "partial");
  assert.equal(b({ received: 1000 }), "paid");
  assert.equal(b({ today: "2027-01-01", received: 10 }), "overdue");
  assert.equal(b({ live: false }), "not_due");
  assert.equal(b({ cancelled: true, live: false }), "cancelled");
});
test("contact details are found, and ordinary text is left alone", () => {
  for (const x of [
    "call 98765 43210",
    "+91-98765-43210",
    "a.b@shop.in",
    "a (at) shop.in",
    "DM @thari.weaves",
    "instagram.com/thari",
    "wa.me/919876543210",
  ])
    assert.notEqual(contactIn(x), "", x);
  for (const x of [
    "2 reels by 2026-12-31 for ₹50,000",
    "Budget 45000 to 60000",
    "Wear size 38, shoot at 10.30",
    "Drape 6 sarees @ the store",
    "Post on 14 Jan 2027",
  ])
    assert.equal(contactIn(x), "", x);
});
test("periods and charts", () => {
  assert.equal(readPeriod({ range: "fy" }, "2026-12-25").from, "2026-04-01");
  assert.equal(readPeriod({ range: "fy" }, "2027-02-01").from, "2026-04-01");
  assert.equal(readPeriod({}, "2026-12-25").from, "2026-01-01");
  const odd = readPeriod({ range: "custom", from: "2026-13-45", to: "x" }, "2026-12-25");
  assert.ok(odd.from <= odd.to);
  const s = slots(readPeriod({}, "2026-12-25"));
  assert.equal(s.length, 12);
  assert.deepEqual(
    perSlot(s, [
      { on: "2026-01-31", value: 5 },
      { on: "2026-12-01", value: 7 },
      { on: "2025-12-31", value: 100 },
    ]),
    [5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7],
  );
  const w = slots(readPeriod({ range: "30d" }, "2026-12-25"));
  assert.equal(
    perSlot(
      w,
      Array.from({ length: 30 }, (_, i) => ({ on: addDays("2026-12-25", -i) })),
    ).reduce((a, b) => a + b),
    30,
  );
});

test("log: a failed save tells the reason, never the names, numbers or passwords in it", () => {
  const cause = Object.assign(new Error('duplicate key value violates unique constraint "user_email_unique"'), { code: "23505" });
  const e = Object.assign(new Error('Failed query: insert into "user" values ($1, $2)\nparams: priya@example.com,9876543210'), {
    query: 'insert into "user" values ($1, $2)',
    params: ["priya@example.com", "9876543210"],
    cause,
  });
  const told = describe(e),
    text = JSON.stringify(told);
  assert.equal(told.code, "23505");
  assert.match(text, /user_email_unique/);
  assert.doesNotMatch(text, /priya|98765/);
  assert.equal(describe("plain text").message, "plain text");
});
test("entry numbers: only whole numbers that can exist are let through", () => {
  assert.equal(entryId("12"), 12);
  for (const bad of [0, -1, 1.5, 1e99, 3_000_000_000, "abc", null, undefined, {}, [], NaN])
    assert.throws(() => entryId(bad), /could not be found/, String(bad));
});
test("known device: the note works for its own login only and cannot be made up", () => {
  process.env.AUTH_SECRET = "only-for-this-check";
  const note = deviceNote("owner@example.com", true),
    cookie = note.split(";")[0],
    on = (c: string) => new Headers({ cookie: `a=b; ${c}` });
  assert.match(note, /HttpOnly; SameSite=Lax; .*Secure/);
  assert.ok(knownDevice(on(cookie), "OWNER@example.com "));
  assert.equal(knownDevice(on(cookie), "someone@example.com"), null);
  assert.equal(knownDevice(on(cookie.slice(0, -2) + "xx"), "owner@example.com"), null);
  for (const c of ["hub.device=", "hub.device=abc", "hub.device=abc.", "x=y"]) assert.equal(knownDevice(on(c), "owner@example.com"), null);
});
test("days and amounts look the same as before", () => {
  assert.equal(rupees(12345600), "₹1,23,456");
  assert.equal(rupees(12345650), "₹1,23,456.50");
  assert.equal(day("2026-09-05"), "5 Sep 2026");
  assert.equal(day(null), "");
  assert.equal(monthName("2026-09"), "Sep 26");
  /* late in the evening in London it is already tomorrow in India */
  assert.equal(dayOf(new Date("2026-12-27T20:00:00Z")), "2026-12-28");
});
test("sign-in name: a short name is a test login, an email stays as typed", () => {
  assert.equal(fullLogin(" brand "), "brand@hub.test");
  assert.equal(fullLogin(" me@shop.in "), "me@shop.in");
  assert.equal(fullLogin("  "), "");
});
