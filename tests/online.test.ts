/* The stricter rules that start once the app has a web address of its own. */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { Browser, Page } from "playwright-core";
import { go, nextSave, openBrowser, phoneCode, says, startApp } from "./helpers";

const url = "http://localhost:3402",
  secretText = "only-for-this-test-aaaaaaaaaaaaaaaaaaaaaaaa";
const db: Record<string, string> = process.env.TEST_DATABASE_URL_2 ? { DATABASE_URL: process.env.TEST_DATABASE_URL_2 } : {};
let app: Awaited<ReturnType<typeof startApp>>, browser: Browser, p: Page;
before(async () => {
  browser = await openBrowser();
  p = await browser.newPage();
});
after(async () => {
  await browser?.close();
  await app?.stop();
});

test("online without a setup code, nobody can claim the app", async () => {
  const bare = await startApp(3403, { APP_URL: "http://localhost:3403", AUTH_SECRET: secretText });
  try {
    await go(p, `${bare.url}/setup`);
    assert.match(await p.innerText("main"), /no setup code/);
    assert.equal(await p.locator("#f-password").count(), 0);
  } finally {
    await bare.stop();
  }
});
test("setup needs the code, offers no sample data, and only one person can win", async () => {
  app = await startApp(3402, { APP_URL: url, AUTH_SECRET: secretText, SETUP_CODE: "blue-kite-42", ...db });
  await go(p, `${url}/setup`);
  assert.equal(await p.getByText("sample data").count(), 0);
  for (const [k, v] of Object.entries({ code: "wrong", name: "Owner", email: "owner@test.in", password: "seven quiet mango trees" }))
    await p.fill(`#f-${k}`, v);
  await p.click("button[type=submit]");
  assert.ok(await says(p, "setup code is not right"));
  await p.fill("#f-code", "blue-kite-42");
  const save = await nextSave(p, () => p.click("button[type=submit]"), true);
  const answers = await Promise.all(
    Array.from({ length: 4 }, async () => (await p.request.post(save.url, { headers: save.headers, data: save.data! })).text()),
  );
  assert.equal(answers.filter((x) => x.includes("All set")).length, 1);
  assert.equal(answers.filter((x) => x.includes("already finished")).length, 3);
});
test("an office login can do nothing until the phone code is on", async () => {
  await go(p, `${url}/login`);
  await p.fill("#email", "owner@test.in");
  await p.fill("#password", "seven quiet mango trees");
  await p.click("form button[type=submit]");
  await p.waitForURL("**/phone-code");
  await go(p, `${url}/admin`);
  assert.match(p.url(), /phone-code/);
  assert.equal((await p.request.get(`${url}/api/export/influencers`)).status(), 403);
  await p.fill("#password", "seven quiet mango trees");
  await p.click("button:has-text('Next')");
  await p.locator("svg[role=img]").waitFor();
  const secret = (await p.innerText("p.break-all")).replace(/\s/g, "");
  await p.locator("form label", { hasText: "written these down" }).click();
  await p.fill("#code", phoneCode(secret));
  await p.click("button:has-text('Switch it on')");
  await p.waitForURL("**/admin");
  await p.locator("main h1").first().waitFor();
  assert.match(await p.innerText("main"), /Your agency today/);
});
test("a sign-in from another web address is refused", async () => {
  const r = await fetch(`${url}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://evil.example", cookie: "x=1" },
    body: JSON.stringify({ email: "owner@test.in", password: "seven quiet mango trees" }),
  });
  assert.equal(r.status, 403);
});
