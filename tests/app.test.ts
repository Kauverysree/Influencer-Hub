/* Opens the real app in a browser and uses it the way people do. Run "npm run build" first, then "npm run test:app". */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { Browser, BrowserContext, Page } from "playwright-core";
import { DIALOG as D, go, nextSave, openBrowser, phoneCode, says, signIn, startApp } from "./helpers";

const db: Record<string, string> = process.env.TEST_DATABASE_URL ? { DATABASE_URL: process.env.TEST_DATABASE_URL } : {};
let app: Awaited<ReturnType<typeof startApp>>,
  browser: Browser,
  B = "";
let boss: Page, person: Page, brand: Page, visitor: Page;
let iid = "",
  did = "",
  bid = "",
  rid = "",
  approve: Awaited<ReturnType<typeof nextSave>>;
const errors: string[] = [];
async function open(size = { width: 1440, height: 900 }, ctx?: BrowserContext) {
  const p = await (ctx ?? (await browser.newContext({ viewport: size }))).newPage();
  p.on("pageerror", (e) => errors.push(`${p.url()} ${e}`));
  p.on("console", (m) => {
    if (m.type() === "error" && !/status of 4|ERR_FAILED/.test(m.text())) errors.push(`${p.url()} ${m.text()}`);
  });
  return p;
}
/** The words on the page, once the grey loading shapes are gone. */
const main = async (p: Page) => {
  await p.locator("main h1:visible").first().waitFor();
  return p.innerText("main");
};
const newPassword = async (p: Page, email: string, old: string, next: string) => {
  await signIn(p, B, email, old);
  assert.match(p.url(), /change-password/);
  await go(p, `${B}/creator`);
  assert.match(p.url(), /change-password/);
  await p.fill("#f-current", old);
  await p.fill("#f-next", next);
  await p.fill("#f-again", next);
  await p.click("button:has-text('Change password')");
  await p.waitForURL("**/login", { timeout: 15000 });
  await signIn(p, B, email, next);
};
const givenPassword = async (p: Page) => {
  await p.locator(`${D} pre`).waitFor();
  return /Password: (\S+)/.exec(await p.innerText(`${D} pre`))![1];
};

before(async () => {
  app = await startApp(3401, db);
  B = app.url;
  browser = await openBrowser();
  [boss, person, brand, visitor] = [await open(), await open(), await open(), await open()];
});
after(async () => {
  await browser?.close();
  await app?.stop();
});

test("first setup: weak password refused, then the super admin is made", async () => {
  await go(boss, B);
  assert.match(boss.url(), /setup/);
  await boss.fill("#f-name", "Suren");
  await boss.fill("#f-email", "suren@test.in");
  await boss.fill("#f-password", "short");
  await boss.click("button:has-text('Create my login')");
  assert.ok(await says(boss, "characters for the password"));
  await boss.fill("#f-password", "seven quiet mango trees");
  await boss.click("button:has-text('Create my login')");
  await boss.waitForURL("**/admin", { timeout: 60000 });
  await go(visitor, `${B}/setup`);
  assert.match(visitor.url(), /login/);
});
test("nothing asks for bank, card or tax details, and no money can be sent", async () => {
  const words = /\b(IFSC|PAN|GSTIN|GST|TDS|SGST|IGST|invoice|account number|card number|UPI ID|Pay now)\b/;
  for (const u of [
    "/admin",
    "/admin/influencers/3",
    "/admin/influencers/3?tab=edit",
    "/admin/influencers/3?tab=social",
    "/admin/influencers/new",
    "/admin/brands/1",
    "/admin/brands/new",
    "/admin/deals",
    "/admin/deals/5",
    "/admin/deals/new",
    "/admin/payments",
    "/admin/payments?tab=in",
    "/admin/payments?tab=out",
    "/admin/payments?tab=all",
    "/admin/reports",
    "/admin/master",
    "/admin/settings",
    "/admin/settings?tab=modules",
    "/admin/settings?tab=brandLogin",
    "/admin/settings?tab=influencerLogin",
    "/admin/templates",
    "/admin/website",
    "/admin/users?tab=roles",
    "/",
  ]) {
    await go(boss, B + u);
    const hit = words.exec(await boss.innerText("body"));
    assert.equal(hit?.[0], undefined, `${u} still says ${hit?.[0]}`);
  }
  await go(boss, `${B}/admin/payments`);
  assert.match(await main(boss), /No money moves through this app/);
});
test("add an influencer with a photo; brands never see the phone number, and hiding works", async () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAwAAAAQCAIAAACtAwlQAAAAGklEQVR4XmMMLZ/JQAgwEVIAAqOKRoOAgQEAXf8BhTtQrxoAAAAASUVORK5CYII=",
    "base64",
  );
  await go(boss, `${B}/admin/influencers/new`);
  await boss.setInputFiles("#f-photo", { name: "a.png", mimeType: "image/png", buffer: png });
  await boss.locator("img[src^='/files/']").waitFor();
  await boss.fill("#f-name", "Test Person");
  await boss.click("button:has-text('Food')");
  await boss.fill("#f-phone", "98765 43210");
  await boss.locator("form button[type=submit]").click();
  await boss.waitForURL(/influencers\/\d+$/);
  iid = boss.url().split("/").at(-1)!;
  await go(visitor, `${B}/influencers/test-person`);
  assert.equal(await visitor.innerText("h1"), "Test Person");
  assert.ok(!(await visitor.content()).includes("98765"));
  await go(boss, `${B}/admin/influencers/${iid}`);
  await boss.getByRole("switch", { name: "Visible to brands" }).click();
  assert.ok(await says(boss, "hidden from brands"));
  assert.equal((await visitor.goto(`${B}/influencers/test-person`))!.status(), 404);
  await boss.getByRole("switch", { name: "Visible to brands" }).click();
  assert.ok(await says(boss, "is visible to brands"));
});
test("logins: a temporary password must be changed before anything else works", async () => {
  await go(boss, `${B}/admin/influencers/${iid}?tab=login`);
  await boss.click("button:has-text('Create login')");
  await boss.fill(`${D} #f-email`, "person@test.in");
  await boss.click(`${D} button:has-text('Create login')`);
  const first = await givenPassword(boss);
  await signIn(person, B, "person@test.in", first);
  assert.equal((await person.request.post(`${B}/api/upload`, { data: Buffer.from("89504e470d0a1a0a", "hex") })).status(), 403);
  await person.context().clearCookies();
  await newPassword(person, "person@test.in", first, "Newpass-123");
  await go(boss, `${B}/admin/brands/new`);
  await boss.fill("#f-name", "Nadu Bakes");
  await boss.fill("#f-contactName", "Asha");
  await boss.fill("#f-phone", "90000 11122");
  await boss.locator("form button[type=submit]").click();
  await boss.waitForURL(/brands\/\d+$/);
  bid = boss.url().split("/").at(-1)!;
  await go(boss, `${B}/admin/brands/${bid}?tab=login`);
  await boss.click("button:has-text('Create login')");
  await boss.fill(`${D} #f-email`, "bakes@test.in");
  await boss.click(`${D} button:has-text('Create login')`);
  await newPassword(brand, "bakes@test.in", await givenPassword(boss), "Brandpass-123");
});
test("a brand asks; the influencer sees nothing until the office approves", async () => {
  await go(brand, `${B}/partner/influencers`);
  await brand.click("button[aria-label='Add Test Person to your list']");
  await brand.click("button[aria-label='Add Joel Anbu to your list']");
  await brand.click("a:has-text('Send request')");
  await brand.waitForURL("**/partner/requests/new");
  assert.ok(await says(brand, "Each person becomes a request of its own"));
  for (const [k, v] of Object.entries({ title: "Cake launch", message: "Taste our new plum cake", budget: "50000" }))
    await brand.fill(`#f-${k}`, v);
  await brand.selectOption("#f-workTypeId", { label: "Reel" });
  await brand.click("form button[type=submit]");
  await brand.waitForURL(/partner\/requests$/);
  await brand.waitForLoadState("networkidle");
  assert.equal((await main(brand)).split("Cake launch").length - 1, 2);
  assert.match(await main(brand), /We are looking at it/);
  rid = (await brand.locator("tr", { hasText: "Test Person" }).locator("a").first().getAttribute("href"))!.split("/").at(-1)!;
  await go(person, `${B}/creator/requests`);
  assert.doesNotMatch(await person.content(), /Cake launch|Nadu Bakes/);
  /* the office asks first, the brand answers */
  await go(boss, `${B}/admin/requests/${rid}`);
  await boss.click("button:has-text('Ask the brand')");
  await boss.fill(`${D} #f-question`, "How many cakes?");
  await boss.click(`${D} button:has-text('Send question')`);
  assert.ok(await says(boss, "Question sent"));
  await go(brand, `${B}/partner/requests/${rid}`);
  assert.match(await main(brand), /How many cakes/);
  await brand.fill("#f-reply", "Two boxes");
  await brand.click("button:has-text('Send answer')");
  assert.ok(await says(brand, "Answer sent"));
  await go(person, `${B}/creator/requests`);
  assert.doesNotMatch(await person.content(), /Cake launch/);
});
test("the office approves with a price; contact details in the text are refused", async () => {
  await go(boss, `${B}/admin/requests/${rid}`);
  assert.match(await main(boss), /Two boxes/);
  await boss.click("button:has-text('Approve and send to influencer')");
  assert.equal(await boss.inputValue(`${D} #f-brandPrice`), "50000");
  assert.equal(await boss.inputValue(`${D} #f-offerAmount`), "40000");
  await boss.fill(`${D} #f-offerAmount`, "41250");
  for (const bad of ["Taste the cake, call Asha on 90000 11122", "Mail asha@nadubakes.in", "Ask @nadubakes on Instagram"]) {
    await boss.fill(`${D} #f-brief`, bad);
    await boss.click(`${D} button:has-text('Approve and send')`);
    assert.ok(await says(boss, "only through the office"), bad);
    await boss.waitForTimeout(300);
  }
  approve = await nextSave(boss, async () => {
    await boss.fill(`${D} #f-brief`, "Taste the plum cake on camera");
    await boss.click(`${D} button:has-text('Approve and send')`);
  });
  assert.ok(await says(boss, "Sent to Test Person"));
  await go(brand, `${B}/partner/requests/${rid}`);
  assert.match(await main(brand), /Approved, asking the influencer/);
  assert.doesNotMatch(await brand.content(), /41,250|4125000|8,750|875000|98765/);
});
test("the influencer sees only their own amount, answers, and the office starts the campaign", async () => {
  await go(person, `${B}/creator/requests`);
  assert.match(await main(person), /Cake launch[\s\S]*₹41,250/);
  assert.doesNotMatch(await person.content(), /50,000|5000000|8,750|875000|11122|Asha|Two boxes/);
  await person.click("button:has-text('Accept')");
  const yes = await nextSave(person, () => person.click(`${D} button:has-text('Yes, I accept')`));
  assert.ok(await says(person, "Accepted"));
  assert.match(await (await person.request.post(yes.url, { headers: yes.headers, data: yes.data! })).text(), /already moved on/);
  /* the same button pressed by someone else does nothing */
  for (const p of [brand, visitor])
    assert.match(
      await (await p.request.post(yes.url, { headers: yes.headers, data: yes.data! })).text(),
      /does not allow|session has ended/,
    );
  await go(boss, `${B}/admin/requests/${rid}`);
  assert.match(await main(boss), /Test Person said yes/);
  await boss.click("button:has-text('Start the campaign')");
  await boss.waitForURL(/deals\/\d+$/);
  did = boss.url().split("/").at(-1)!;
  await boss.waitForLoadState("networkidle");
  assert.match(await main(boss), /₹50,000[\s\S]*₹8,750[\s\S]*₹41,250/);
  await go(brand, `${B}/partner/requests/${rid}`);
  assert.match(await main(brand), /Now a campaign/);
  await go(boss, `${B}/admin/requests/${rid}`);
  const trail = await main(boss);
  for (const x of [
    "sent by Nadu Bakes",
    "Asked the brand",
    "answered the question",
    "Approved and sent to Test Person",
    "accepted the request",
    "a campaign",
  ])
    assert.ok(trail.includes(x), x);
});
test("rejecting, declining and taking back", async () => {
  await go(boss, `${B}/admin/requests?q=Joel`);
  await boss.locator("tr", { hasText: "Cake launch" }).locator("a").first().click();
  await boss.waitForURL(/requests\/\d+$/);
  await boss.waitForLoadState("networkidle");
  await boss.click("button:has-text('Reject')");
  await boss.fill(`${D} #f-reason`, "Joel is travelling that week");
  await boss.click(`${D} button:has-text('Reject')`);
  assert.ok(await says(boss, "Request rejected"));
  await go(brand, `${B}/partner/requests?group=rejected`);
  await brand.click("a:has-text('Cake launch')");
  assert.ok(await says(brand, "Joel is travelling that week"));
  await go(brand, `${B}/partner/requests/new`);
  await brand.fill("#f-message", "Another idea");
  await brand.click("form button[type=submit]");
  await brand.waitForURL(/partner\/requests$/);
  await brand.click("a:has-text('Another idea')");
  await brand.waitForURL(/requests\/\d+$/);
  await brand.click("button:has-text('Take back')");
  await brand.click(`${D} button:has-text('Take it back')`);
  assert.ok(await says(brand, "Request taken back"));
  /* the sample influencer says no, and the office suggests someone else */
  const nila = await open();
  await signIn(nila, B, "influencer@example.com", "Influencer@2026");
  await go(nila, `${B}/creator/requests`);
  const card = nila.locator("article", { hasText: "Night cream first week" });
  await card.getByRole("button", { name: "Decline" }).click();
  await nila.fill("#why", "Too busy");
  await nila.click(`${D} button.btn-bad`);
  assert.ok(await says(nila, "Declined"));
  await go(boss, `${B}/admin/requests/4`);
  assert.match(await main(boss), /Too busy/);
  await boss.click("button:has-text('Suggest someone else')");
  assert.ok(await says(boss, "open again"));
  await nila.close();
});
test("a post goes to the office first, then to the brand, and changes come back through the office", async () => {
  await go(person, `${B}/creator/deals`);
  await person.click("button:has-text('Add post link')");
  await person.fill(`${D} #f-postUrl`, "javascript:alert(1)");
  await person.click(`${D} button:has-text('Send for checking')`);
  assert.ok(await says(person, "Check the link"));
  await person.fill(`${D} #f-postUrl`, "instagram.com/reel/abc");
  await person.click(`${D} button:has-text('Send for checking')`);
  assert.ok(await says(person, "sent for checking"));
  await go(brand, `${B}/partner/deals/${did}`);
  assert.match(await main(brand), /We are checking it/);
  assert.doesNotMatch(await brand.content(), /reel\/abc/);
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.click("button:has-text('Show to the brand')");
  assert.ok(await says(boss, "Post updated"));
  await go(brand, `${B}/partner/deals/${did}`);
  assert.match(await brand.content(), /reel\/abc/);
  await brand.click("button:has-text('Ask for changes')");
  await brand.fill(`${D} #f-feedback`, "Show the box, my number is 90000 11122");
  await brand.click(`${D} button:has-text('Send to the office')`);
  assert.ok(await says(brand, "They pass it on"));
  await go(person, `${B}/creator/deals`);
  assert.doesNotMatch(await person.content(), /Show the box|11122/);
  assert.match(await main(person), /Being checked/);
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.click("button:has-text('Pass on the changes')");
  await boss.click(`${D} button:has-text('Send to the influencer')`);
  assert.ok(await says(boss, "only through the office"));
  await boss.fill(`${D} #f-feedback`, "Please show the box");
  await boss.click(`${D} button:has-text('Send to the influencer')`);
  assert.ok(await says(boss, "Post updated"));
  await go(person, `${B}/creator/deals`);
  assert.match(await main(person), /Please show the box/);
  await person.click("button:has-text('Change the link')");
  await person.fill(`${D} #f-postUrl`, "instagram.com/reel/two");
  await person.click(`${D} button:has-text('Send for checking')`);
  assert.ok(await says(person, "sent for checking"));
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.click("button:has-text('Show to the brand')");
  assert.ok(await says(boss, "Post updated"));
  await go(brand, `${B}/partner/deals/${did}`);
  await brand.click("button:has-text('Looks good')");
  assert.ok(await says(brand, "office finishes the rest"));
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.click("button:has-text('Approve post')");
  assert.ok(await says(boss, "Post updated"));
  await go(person, `${B}/creator/deals`);
  assert.match(await main(person), /Approved/);
});
test("payment tracking: each side sees its own status, and paid always follows from records", async () => {
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.click("button:has-text('Record money received')");
  assert.equal(await boss.inputValue(`${D} #f-amount`), "50000");
  await boss.fill(`${D} #f-amount`, "60000");
  await boss.click(`${D} button:has-text('Save record')`);
  assert.ok(await says(boss, "owes only ₹50,000"));
  await boss.fill(`${D} #f-amount`, "20000");
  await boss.fill(`${D} #f-reference`, "BANK-778");
  await boss.fill(`${D} #f-note`, "Private first half");
  await boss.click(`${D} button:has-text('Save record')`);
  assert.ok(await says(boss, "Payment recorded"));
  await boss.waitForTimeout(700);
  assert.match(await main(boss), /₹30,000/);
  await go(brand, `${B}/partner/transactions`);
  assert.match(await main(brand), /BANK-778[\s\S]*Recorded[\s\S]*₹20,000[\s\S]*₹30,000/);
  assert.doesNotMatch(await brand.content(), /Private first half|41,250/);
  /* the same save sent six times at once is accepted once */
  await boss.click("button:has-text('Record money received')");
  const save = await nextSave(boss, () => boss.click(`${D} button:has-text('Save record')`), true);
  const answers = await Promise.all(
    Array.from({ length: 6 }, async () => (await boss.request.post(save.url, { headers: save.headers, data: save.data! })).text()),
  );
  assert.equal(answers.filter((x) => x.includes("Payment recorded")).length, 1);
  assert.equal(answers.filter((x) => x.includes("owes only")).length, 5);
  for (const p of [person, brand, visitor])
    assert.match(
      await (await p.request.post(save.url, { headers: save.headers, data: save.data! })).text(),
      /does not allow|session has ended/,
    );
  /* status by hand, then part payment, then the rest */
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.click("button[aria-label='Change the payment status of Test Person']");
  assert.doesNotMatch(await boss.innerText(`${D} #f-step`), /Paid|Overdue/);
  await boss.selectOption(`${D} #f-step`, { label: "Processing" });
  await boss.fill(`${D} #f-dueOn`, "2099-01-31");
  await boss.click(`${D} button:has-text('Save status')`);
  assert.ok(await says(boss, "Payment status saved"));
  await go(person, `${B}/creator/earnings`);
  assert.match(await main(person), /₹41,250[\s\S]*31 Jan 2099[\s\S]*Processing/);
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.click("button:has-text('Record payment')");
  assert.equal(await boss.inputValue(`${D} #f-amount`), "41250");
  await boss.fill(`${D} #f-amount`, "11250");
  await boss.fill(`${D} #f-reference`, "UTR-1");
  await boss.click(`${D} button:has-text('Save record')`);
  assert.ok(await says(boss, "Payment recorded"));
  await go(person, `${B}/creator/earnings`);
  assert.match(await main(person), /Partially paid/);
  assert.match(await main(person), /UTR-1/);
  assert.match(await main(person), /₹30,000/);
  assert.doesNotMatch(await person.content(), /BANK-778|50,000/);
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.click("button[aria-label='Change the payment status of Test Person']");
  await boss.fill(`${D} #f-dueOn`, "2020-01-31");
  await boss.click(`${D} button:has-text('Save status')`);
  assert.ok(await says(boss, "Payment status saved"));
  await go(person, `${B}/creator/earnings`);
  assert.match(await main(person), /Overdue/);
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.click("button:has-text('Record payment')");
  await boss.click(`${D} button:has-text('Save record')`);
  assert.ok(await says(boss, "Payment recorded"));
  await go(person, `${B}/creator/earnings`);
  const mine = await main(person);
  assert.match(mine, /Paid/);
  assert.doesNotMatch(mine.split("Payments received")[0].split("Last payment").at(-1)!, /Overdue/);
  /* recorded is not the same as checked with the bank */
  await go(boss, `${B}/admin/payments?tab=all&q=BANK-778`);
  assert.match(await main(boss), /1 transaction/);
  assert.match(await main(boss), /Recorded/);
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.locator("tr", { hasText: "BANK-778" }).getByRole("button", { name: "Check with bank" }).click();
  await boss.click(`${D} button:has-text('Yes, it is there')`);
  assert.ok(await says(boss, "Marked as checked"));
  await boss.waitForTimeout(500);
  await go(brand, `${B}/partner/transactions`);
  assert.match(await main(brand), /Checked with bank/);
  /* a removed record is crossed out and kept */
  await boss.locator("tr", { hasText: "BANK-778" }).getByRole("button", { name: "Remove" }).click();
  await boss.click(`${D} button:has-text('Remove')`);
  assert.ok(await says(boss, "crossed out"));
  await boss.waitForTimeout(600);
  assert.match(await main(boss), /Removed\s+by Suren/);
  await go(boss, `${B}/admin/payments?tab=in`);
  assert.match(await main(boss), /Nadu Bakes/);
});
test("figures on the dashboards add up to the records", async () => {
  const n = (t: string) => Number(t.replace(/[^\d]/g, ""));
  await go(boss, `${B}/admin/payments?tab=all&range=all`);
  const line = /Received (₹[\d,]+), paid out (₹[\d,]+)/.exec(await main(boss))!;
  await go(boss, `${B}/admin?range=all`);
  const box = async (label: string) => n(await boss.locator("dl > div", { hasText: label }).first().locator("dd").first().innerText());
  assert.equal(await box("Received from brands"), n(line[1]));
  assert.equal(await box("Paid to influencers"), n(line[2]));
  await go(boss, `${B}/admin/payments?tab=in`);
  const owed = (await boss.locator("td[data-label='Still owes']").allInnerTexts()).reduce((a, x) => a + n(x), 0);
  await go(boss, `${B}/admin`);
  assert.equal(await box("Brands still owe"), owed);
  await go(boss, `${B}/admin/requests`);
  const all = n(await boss.locator("nav[aria-label=Sections] a").first().innerText());
  await go(boss, `${B}/admin?range=all`);
  assert.equal(n(await boss.locator("section", { hasText: "Received in this period" }).first().locator("b").first().innerText()), all);
  /* a filter in the address changes the numbers, and nonsense in it does no harm */
  await go(boss, `${B}/admin?range=custom&from=1999-01-01&to=1999-02-01`);
  assert.equal(await box("Received from brands"), 0);
  assert.equal((await go(boss, `${B}/admin?range=custom&from=x&to=%27&kind=zzz&page=-1`)).status(), 200);
});
test("messages go only through the office", async () => {
  await go(brand, `${B}/partner/messages`);
  await brand.fill("#chat", "Can we add one story?");
  const save = await nextSave(brand, () => brand.click("button:has-text('Send')"));
  await brand.waitForTimeout(500);
  assert.match(await main(brand), /one story/);
  await go(person, `${B}/creator/messages`);
  assert.doesNotMatch(await person.content(), /one story/);
  await go(boss, `${B}/admin/messages?brand=${bid}`);
  assert.match(await main(boss), /one story/);
  await boss.fill("#chat", "Test Person is on 98765 43210");
  await boss.click("button:has-text('Send')");
  assert.ok(await says(boss, "only through the office"));
  await boss.fill("#chat", "Yes, we ask them");
  await boss.click("button:has-text('Send')");
  assert.ok(await says(boss, "Message sent"));
  await go(brand, `${B}/partner/messages`);
  assert.match(await main(brand), /Yes, we ask them/);
  assert.match(await main(brand), /The office/);
  assert.doesNotMatch(await brand.content(), /Suren/);
  assert.match(await (await visitor.request.post(save.url, { headers: save.headers, data: save.data! })).text(), /session has ended/);
});
test("nobody reaches another role's pages or records by changing the address", async () => {
  for (const u of ["/admin", "/admin/payments", "/admin/requests/1", "/admin/search?q=nila", "/creator", "/creator/earnings"]) {
    await go(brand, B + u);
    assert.match(brand.url(), /\/partner$/, u);
  }
  for (const u of ["/admin", "/admin/messages", "/partner", "/partner/transactions", "/partner/requests/1"]) {
    await go(person, B + u);
    assert.match(person.url(), /\/creator$/, u);
  }
  for (const u of ["/admin", "/creator", "/partner", "/partner/influencers"]) {
    await go(visitor, B + u);
    assert.match(visitor.url(), /login/, u);
  }
  for (const u of ["/partner/deals/5", "/partner/requests/1", "/partner/requests/3"])
    assert.equal((await brand.goto(B + u))!.status(), 404, u);
  for (const u of [
    "/partner",
    "/partner/deals",
    `/partner/deals/${did}`,
    "/partner/requests",
    "/partner/influencers/test-person",
    "/partner/transactions",
    "/influencers/test-person",
  ]) {
    await go(brand, B + u);
    assert.doesNotMatch(await brand.content(), /41,250|4125000|8,750|875000|commissionAmount|98765|person@test/, u);
  }
  for (const u of ["/creator", "/creator/deals", "/creator/requests", "/creator/earnings", "/creator/profile"]) {
    await go(person, B + u);
    assert.doesNotMatch(await person.content(), /50,000|5000000|8,750|875000|11122|bakes@test/, u);
  }
  for (const p of [brand, person, visitor])
    assert.match(
      await (await p.request.post(approve.url, { headers: approve.headers, data: approve.data! })).text(),
      /does not allow|session has ended/,
    );
});
test("cancelling a campaign with money on it asks first, and money given back is recorded", async () => {
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.locator("select[aria-label=Stage]").selectOption({ label: "Cancelled" });
  assert.ok(await says(boss, "Cancel this campaign?"));
  await boss.click("button:has-text('Keep it')");
  await boss.locator("select[aria-label=Stage]").selectOption({ label: "Completed" });
  assert.ok(await says(boss, "Moved to Completed"));
  await boss.waitForTimeout(500);
  await boss.locator("select[aria-label=Stage]").selectOption({ label: "Cancelled" });
  await boss.click("button:has-text('Cancel the campaign')");
  assert.ok(await says(boss, "Moved to Cancelled"));
  await go(boss, `${B}/admin/payments?tab=in&state=cancelled`);
  assert.match(await main(boss), /Nadu Bakes/);
  await go(brand, `${B}/partner/deals/${did}`);
  assert.match(await main(brand), /Cancelled/);
  await go(boss, `${B}/admin/deals/${did}`);
  await boss.click("button:has-text('Record money returned')");
  await boss.click(`${D} button:has-text('Save record')`);
  assert.ok(await says(boss, "Payment recorded"));
  await boss.waitForTimeout(600);
  assert.match(await main(boss), /Returned to Nadu Bakes/);
});
test("brands: hide, unhide, switch off and on without losing records", async () => {
  await go(boss, `${B}/admin/brands`);
  await boss.locator("tr", { hasText: "Nadu Bakes" }).getByRole("button", { name: "Hide" }).click();
  assert.ok(await says(boss, "is hidden"));
  await go(boss, `${B}/admin/brands`);
  assert.doesNotMatch(await main(boss), /Nadu Bakes/);
  assert.match(await main(boss), /1 hidden/);
  await go(boss, `${B}/admin/deals?view=list`);
  assert.match(await main(boss), /Cake launch/);
  await go(boss, `${B}/admin/brands?status=hidden`);
  await boss.locator("tr", { hasText: "Nadu Bakes" }).getByRole("button", { name: "Unhide" }).click();
  assert.ok(await says(boss, "back in the lists"));
  await go(boss, `${B}/admin/brands/${bid}`);
  await boss.click("button:has-text('Deactivate')");
  await boss.click(`${D} button:has-text('Deactivate')`);
  assert.ok(await says(boss, "switched off"));
  await go(brand, `${B}/partner`);
  assert.match(brand.url(), /login/);
  await boss.waitForTimeout(400);
  await boss.click("button:has-text('Activate')");
  assert.ok(await says(boss, "is now active"));
  await signIn(brand, B, "bakes@test.in", "Brandpass-123");
  assert.match(brand.url(), /partner/);
});
test("office actions are refused for everyone else", async () => {
  await go(boss, `${B}/admin/influencers`);
  const save = await nextSave(boss, () => boss.getByRole("switch", { name: "Show Joel Anbu to brands" }).click());
  await boss.waitForTimeout(400);
  await boss.getByRole("switch", { name: "Show Joel Anbu to brands" }).click();
  await boss.waitForTimeout(500);
  for (const [who, p] of [
    ["brand", brand],
    ["influencer", person],
    ["visitor", visitor],
  ] as const)
    assert.match(
      await (await p.request.post(save.url, { headers: save.headers, data: save.data! })).text(),
      /does not allow|session has ended/,
      who,
    );
  for (const p of [visitor, brand, person])
    for (const x of ["payments", "requests", "influencers"]) assert.equal((await p.request.get(`${B}/api/export/${x}`)).status(), 403);
  assert.match(await (await boss.request.get(`${B}/api/export/payments`)).text(), /BANK-778/);
  assert.match(await (await boss.request.get(`${B}/api/export/requests`)).text(), /Cake launch/);
  assert.equal((await visitor.request.post(`${B}/api/upload`, { data: Buffer.from("x") })).status(), 401);
  assert.equal((await boss.request.post(`${B}/api/upload`, { data: Buffer.from("<script>") })).status(), 415);
  assert.equal((await boss.request.post(`${B}/api/upload`, { data: Buffer.alloc(7 * 1024 * 1024, 1) })).status(), 413);
  assert.equal((await visitor.request.get(`${B}/files/..%2fsecret.txt`)).status(), 404);
});
test("a part of the app that is switched off is closed everywhere", async () => {
  const flip = async () => {
    await go(boss, `${B}/admin/settings?tab=modules`);
    await boss.getByRole("switch", { name: "Requests and messages" }).click();
    await boss.click("button:has-text('Save settings')");
    assert.ok(await says(boss, "Saved"));
  };
  await flip();
  await go(boss, `${B}/admin/requests`);
  assert.match(boss.url(), /denied/);
  await go(brand, `${B}/partner/requests`);
  assert.match(brand.url(), /\/partner$/);
  assert.equal((await visitor.goto(`${B}/request`))!.status(), 404);
  assert.match(await (await boss.request.post(approve.url, { headers: approve.headers, data: approve.data! })).text(), /switched off/);
  await flip();
});
test("forgotten password: the same answer for everyone, and the office sends a new one", async () => {
  for (const email of ["person@test.in", "nobody@test.in"]) {
    await go(visitor, `${B}/forgot`);
    await visitor.fill("#f-email", email);
    await visitor.click("form button[type=submit]");
    assert.ok(await says(visitor, "We have told the office"));
  }
  await go(boss, `${B}/admin/users`);
  const box = boss.locator("section", { hasText: "Asked for a new password" });
  assert.match(await box.innerText(), /person@test\.in/);
  assert.doesNotMatch(await box.innerText(), /nobody/);
  await box.getByRole("button", { name: "New password" }).click();
  await boss.click(`${D} button:has-text('Make a new password')`);
  const fresh = await givenPassword(boss);
  await go(person, `${B}/creator`);
  assert.match(person.url(), /login/);
  await newPassword(person, "person@test.in", fresh, "Newpass-456");
  await go(boss, `${B}/admin/users`);
  assert.doesNotMatch(await main(boss), /Asked for a new password/);
});
test("sign out on all devices ends every session", async () => {
  const other = await open();
  await signIn(other, B, "person@test.in", "Newpass-456");
  await go(person, `${B}/creator`);
  await person.click("button[aria-label^='My account']");
  await person.click("button:has-text('Sign out on all devices')");
  await person.click(`${D} button:has-text('Sign out everywhere')`);
  await person.waitForURL("**/login");
  await go(other, `${B}/creator`);
  assert.match(other.url(), /login/);
  await other.close();
  await signIn(person, B, "person@test.in", "Newpass-456");
});
test("a website request without a login becomes a brand and can go ahead", async () => {
  await go(visitor, `${B}/influencers`);
  await visitor.click("button[aria-label='Add Meera Sundar to your list']");
  await visitor.click("a:has-text('Send request')");
  await visitor.waitForURL("**/request*");
  for (const [k, v] of Object.entries({ company: "Walk-in Shop", name: "Ravi", phone: "9000000000", message: "New store opening" }))
    await visitor.fill(`#f-${k}`, v);
  await visitor.click("button:has-text('Send request')");
  assert.ok(await says(visitor, "Request sent"));
  await go(boss, `${B}/admin/requests?q=Walk-in`);
  await boss.locator("tbody a").first().click();
  await boss.waitForURL(/requests\/\d+$/);
  await boss.click("button:has-text('Save Walk-in Shop as a brand')");
  assert.ok(await says(boss, "is saved as a brand"));
  assert.ok(await says(boss, "Approve and send to influencer"));
});
test("staff without the money permission never receive amounts", async () => {
  await go(boss, `${B}/admin/users`);
  await boss.click("button:has-text('Add team member')");
  await boss.fill(`${D} #f-name`, "Mani");
  await boss.fill(`${D} #f-email`, "mani@test.in");
  await boss.selectOption(`${D} #f-roleId`, { label: "Campaign manager" });
  await boss.click(`${D} button:has-text('Create login')`);
  const m = await open(),
    first = await givenPassword(boss);
  await newPassword(m, "mani@test.in", first, "five loud green parrots");
  await go(m, `${B}/admin/deals/${did}`);
  assert.doesNotMatch(await m.content(), /50,000|5000000|41,250|8,750|875000|4125000/);
  await go(m, `${B}/admin/requests/${rid}`);
  assert.doesNotMatch(await m.content(), /50,000|5000000|41,250|4125000/);
  await go(m, `${B}/admin`);
  assert.doesNotMatch(await main(m), /₹/);
  await go(m, `${B}/admin/payments`);
  assert.match(m.url(), /denied/);
});
test("bin: the login stops, cannot be switched on, and a used record cannot be erased", async () => {
  await go(boss, `${B}/admin/influencers/${iid}`);
  await boss.locator("main").getByRole("button", { name: "Delete", exact: true }).first().click();
  await boss.click(`${D} button:has-text('Move to the bin')`);
  await boss.waitForURL("**/admin/influencers");
  await go(person, `${B}/creator`);
  assert.match(person.url(), /login/);
  await go(boss, `${B}/admin/users?tab=influencer`);
  await boss.locator(".rows > div", { hasText: "person@test.in" }).getByRole("button", { name: "Switch on" }).click();
  assert.ok(await says(boss, "is in the bin"));
  await go(boss, `${B}/admin/bin`);
  await boss.click("button:has-text('Delete for good')");
  await boss.locator(D).getByRole("button", { name: "Delete for good" }).click();
  assert.ok(await says(boss, "part of a campaign"));
  await boss.click(`${D} button:has-text('Cancel')`);
  await boss.click("button:has-text('Restore')");
  assert.ok(await says(boss, "restored"));
});
test("sign-up needs the agreement, saves everything or nothing, and waits for approval", async () => {
  const j = await open();
  await go(j, `${B}/join/brand`);
  for (const [k, v] of Object.entries({
    name: "Join Shop",
    contactName: "Jo",
    phone: "9000000001",
    email: "join@test.in",
    password: "password",
  }))
    await j.fill(`#f-${k}`, v);
  await j.click("button[type=submit]");
  assert.ok(await says(j, "Please tick"));
  await j.check("#agree");
  await j.click("button[type=submit]");
  assert.ok(await says(j, "common passwords"));
  await j.fill("#f-password", "Joinpass-1");
  const save = await nextSave(j, () => j.click("button[type=submit]"), true);
  const answers = await Promise.all(
    Array.from({ length: 3 }, async () => (await j.request.post(save.url, { headers: save.headers, data: save.data! })).text()),
  );
  assert.equal(answers.filter((x) => x.includes("Sign-up sent")).length, 1);
  await go(boss, `${B}/admin/brands?status=pending`);
  await go(boss, `${B}/admin/brands`);
  await main(boss);
  assert.equal(await boss.locator("tbody tr", { hasText: "Join Shop" }).count(), 1);
  await go(j, `${B}/login`);
  await j.fill("#email", "join@test.in");
  await j.fill("#password", "Joinpass-1");
  await j.click("form button[type=submit]");
  assert.ok(await says(j, "waiting for approval"));
  await go(j, `${B}/p/privacy`);
  assert.match(await main(j), /What we keep/);
});
test("phone code: set up, needed at the next sign-in, wrong codes refused, backup code works once", async () => {
  await go(boss, `${B}/phone-code`);
  await boss.fill("#password", "wrong password here");
  await boss.click("button:has-text('Next')");
  assert.ok(await says(boss, "password is not right"));
  await boss.fill("#password", "seven quiet mango trees");
  await boss.click("button:has-text('Next')");
  await boss.locator("svg[role=img]").waitFor();
  const secret = (await boss.innerText("p.break-all")).replace(/\s/g, ""),
    codes = (await boss.innerText("form ul")).split(/\s+/).filter(Boolean);
  assert.ok(codes.length >= 8);
  await boss.locator("form label", { hasText: "written these down" }).click();
  await boss.fill("#code", phoneCode(secret));
  await boss.click("button:has-text('Switch it on')");
  await boss.waitForURL("**/admin");
  const p = await open();
  await p.goto(`${B}/login`);
  const enter = async () => {
    await p.fill("#email", "suren@test.in");
    await p.fill("#password", "seven quiet mango trees");
    await p.click("form button[type=submit]");
    await p.locator("#code").waitFor();
  };
  await enter();
  await p.goto(`${B}/admin`);
  assert.match(p.url(), /login/);
  await enter();
  await p.fill("#code", phoneCode(secret) === "000000" ? "111111" : "000000");
  await p.click("button:has-text('Continue')");
  assert.ok(await says(p, "code is not right"));
  await p.click("button:has-text('I do not have my phone')");
  await p.fill("#code", codes[0]);
  await p.click("button:has-text('Continue')");
  await p.waitForURL("**/admin");
  await p.context().clearCookies();
  await p.waitForTimeout(10500);
  await p.goto(`${B}/login`);
  await enter();
  await p.click("button:has-text('I do not have my phone')");
  await p.fill("#code", codes[0]);
  await p.click("button:has-text('Continue')");
  assert.ok(await says(p, "used before"));
});
test("password guessing is stopped, even with made-up addresses", async () => {
  const tryIt = async (password: string, i: number) =>
    (
      await fetch(`${B}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: B, "x-forwarded-for": `9.9.9.${i}` },
        body: JSON.stringify({ email: "BRAND@example.com", password }),
      })
    ).status;
  const all = [];
  for (let i = 0; i < 25; i++) all.push(await tryIt(`wrong-${i}`, i));
  assert.equal(all.filter((x) => x === 401).length, 10);
  assert.equal(all.at(-1), 429);
  assert.equal(await tryIt("Brand@2026", 99), 429);
});
test("website: every page opens, speaks to both sides, and the office can change its words", async () => {
  await go(visitor, B);
  for (const x of [
    "/for-brands",
    "/for-influencers",
    "/brands",
    "/influencers",
    "/instagram-influencers",
    "/campaigns",
    "/about",
    "/contact",
    "/login",
  ])
    assert.ok(await visitor.locator(`a[href="${x}"]`).count(), `the home page has no link to ${x}`);
  assert.ok(!(await visitor.content()).includes("00000 000"), "a phone number is on the home page");
  /* made-up people never link to an account that could belong to someone real */
  for (const u of ["/instagram-influencers", "/influencers/meera-sundar"]) {
    await go(visitor, B + u);
    assert.equal(await visitor.locator('a[href*="instagram.com"]').count(), 0, u);
    assert.ok(await visitor.getByText("Sample", { exact: true }).count(), u);
  }
  await go(boss, `${B}/admin/website`);
  await boss.fill("#f-brandLine", "Brands start here.");
  await boss.locator("form button[type=submit]").click();
  assert.ok(await says(boss, "Settings saved"));
  await go(visitor, B);
  assert.match(await visitor.innerText("h1"), /^Brands start here\./);
});
test("website: search and categories narrow the Instagram list, and a missing category says so", async () => {
  await go(visitor, `${B}/instagram-influencers`);
  await visitor.getByRole("navigation", { name: "Categories" }).getByRole("link", { name: "Travel" }).click();
  await visitor.waitForURL(/niche=/);
  assert.ok(await says(visitor, "Joel Anbu"));
  await visitor.waitForFunction(() => !document.querySelector("#w-page")!.textContent!.includes("Karthik Raja"));
  await visitor.fill("input[type=search]", "nobody at all");
  assert.ok(await says(visitor, "Nobody matches all of these filters"));
  await visitor.goto(`${B}/instagram-influencers`);
  await visitor.getByRole("link", { name: "Photography" }).click();
  assert.ok(await says(visitor, "Nobody in Photography yet"));
});
test("website: the two enquiry forms reach the office, and an influencer waits for approval", async () => {
  await go(visitor, `${B}/contact`);
  for (const [k, v] of Object.entries({
    company: "Enquiry Foods",
    name: "Latha",
    email: "latha@test.in",
    phone: "90000 12121",
    message: "A new millet snack",
  }))
    await visitor.fill(`#f-${k}`, v);
  await visitor.selectOption("#f-budgetRange", { index: 2 });
  await visitor.click("button:has-text('Send brand enquiry')");
  assert.ok(await says(visitor, "Please tick that you agree"));
  await visitor.check("#agree");
  await visitor.click("button:has-text('Send brand enquiry')");
  assert.ok(await says(visitor, "We have your details"));
  await go(boss, `${B}/admin/requests?q=Enquiry`);
  await boss.locator("tbody a").first().click();
  await boss.waitForURL(/requests\/\d+$/);
  assert.match(await main(boss), /A new millet snack[\s\S]*Budget range: ₹25,000/);
  await go(visitor, `${B}/contact?for=influencer`);
  for (const [k, v] of Object.entries({
    name: "Nithya Enquiry",
    email: "nithya@test.in",
    phone: "90000 13131",
    instagram: "https://www.instagram.com/nithya.test/?hl=en",
    followers: "12000",
    location: "coimbatore",
  }))
    await visitor.fill(`#f-${k}`, v);
  await visitor.click("button:has-text('Photography')");
  await visitor.check("#agree");
  await visitor.click("button:has-text('Send influencer enquiry')");
  assert.ok(await says(visitor, "We have your details"));
  assert.equal((await visitor.goto(`${B}/influencers/nithya-enquiry`))!.status(), 404);
  await go(boss, `${B}/admin/influencers?q=Nithya`);
  const words = await main(boss);
  assert.match(words, /Nithya Enquiry/);
  assert.match(words, /Coimbatore/);
});
test("every page fits every screen and shows no errors", { timeout: 900000 }, async () => {
  const sets: Record<string, [string, string, string[]]> = {
    office: [
      "admin@example.com",
      "Admin@2026",
      [
        "",
        "/influencers",
        "/influencers/3",
        "/influencers/3?tab=social",
        "/influencers/3?tab=work",
        "/influencers/3?tab=profile",
        "/influencers/3?tab=edit",
        "/influencers/3?tab=payments",
        "/influencers/3?tab=login",
        "/influencers/new",
        "/influencers/import",
        "/brands",
        "/brands/1",
        "/brands/1?tab=payments",
        "/requests",
        "/requests/1",
        "/requests/5",
        "/requests/7",
        "/messages",
        "/messages?brand=1",
        "/search?q=pongal",
        "/shortlists",
        "/shortlists/new",
        "/deals",
        "/deals?view=list",
        "/deals/5",
        "/deals/4",
        "/deals/new",
        "/payments",
        "/payments?tab=in",
        "/payments?tab=out",
        "/payments?tab=all",
        "/reports",
        "/website",
        "/master",
        "/fields",
        "/templates",
        "/users",
        "/settings",
        "/activity",
        "/bin",
      ].map((x) => `/admin${x}`),
    ],
    influencer: [
      "influencer@example.com",
      "Influencer@2026",
      [
        "/creator",
        "/creator/requests",
        "/creator/deals",
        "/creator/earnings",
        "/creator/work",
        "/creator/messages",
        "/creator/profile",
        "/creator/profile?tab=edit",
        "/creator/profile?tab=social",
        "/creator/profile?tab=prices",
        "/phone-code",
        "/change-password",
      ],
    ],
    brand: [
      "bakes@test.in",
      "Brandpass-123",
      [
        "/partner",
        "/partner/influencers",
        "/partner/influencers/nila-ravichandran",
        "/partner/deals",
        `/partner/deals/${did}`,
        "/partner/requests",
        `/partner/requests/${rid}`,
        "/partner/requests/new",
        "/partner/transactions",
        "/partner/messages",
        "/partner/profile",
      ],
    ],
    visitor: [
      "",
      "",
      [
        "/",
        "/for-brands",
        "/for-influencers",
        "/brands",
        "/influencers",
        "/influencers?niche=16",
        "/instagram-influencers",
        "/campaigns",
        "/about",
        "/contact",
        "/contact?for=influencer",
        "/influencers/meera-sundar",
        "/request",
        "/login",
        "/forgot",
        "/join/influencer",
        "/join/brand",
        "/p/privacy",
        "/s/sample-evening",
      ],
    ],
  };
  for (const [who, [email, password, pages]] of Object.entries(sets)) {
    const c = await browser.newContext();
    const p = await open(undefined, c);
    if (email) await signIn(p, B, email, password);
    for (const width of [1440, 1024, 768, 360]) {
      await p.setViewportSize({ width, height: 860 });
      for (const u of pages) {
        const r = await go(p, B + u);
        assert.equal(r.status(), 200, `${who} ${u}`);
        const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(wide <= 1, `${who} ${u} is ${wide}px too wide at ${width}`);
      }
    }
  }
  assert.deepEqual(errors, []);
});
test("sample data can be removed in one step", async () => {
  await go(boss, `${B}/admin/settings?tab=sample`);
  await boss.click("button:has-text('Remove sample data')");
  await boss.click(`${D} button:has-text('Remove sample data')`);
  assert.ok(await says(boss, "Sample data removed"));
  await go(boss, `${B}/admin/users`);
  assert.doesNotMatch(await main(boss), /@example\.com/);
});
