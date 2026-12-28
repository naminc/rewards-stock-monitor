import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { mkdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const target = process.argv[2] || "chrome";
const live = process.argv.includes("--live");
const screenshots =
  !live && target === "chrome" && process.argv.includes("--screenshots");
const skus = live
  ? process.argv.slice(process.argv.indexOf("--live") + 1)
  : ["sample-01"];
assert.ok(
  skus.length && skus.every((s) => /^[a-zA-Z0-9_][\w-]{0,63}$/.test(s)),
  "Supply public SKU identifiers after --live",
);
const urlFor = (sku) => "https://rewards.bing.com/redeem/sku/" + sku;
const dir = resolve(".output/" + target + "-mv3");
const browser = await chromium.launchPersistentContext("", {
  channel: process.env.BROWSER_CHANNEL || "chromium",
  headless: true,
  locale: "en-US",
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
  viewport: { width: 1280, height: 800 },
});
try {
  const worker =
    browser.serviceWorkers()[0] ||
    (await browser.waitForEvent("serviceworker", { timeout: 10000 }));
  const base = new URL(worker.url()).origin.replace(
    "null",
    "chrome-extension://" + new URL(worker.url()).host,
  );
  const page = browser.pages()[0];
  page.setDefaultTimeout(7500);
  page.on("pageerror", (e) => console.error(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(base + "/dashboard.html");
  await page.getByText("Your watchlist is empty").waitFor();
  await mkdir("docs/screenshots", { recursive: true });
  if (screenshots)
    await page.screenshot({ path: "docs/screenshots/overview.png" });
  await page.goto(base + "/popup.html");
  await page.getByText("Your watchlist is empty").waitFor();
  const version = await worker.evaluate(
    () => chrome.runtime.getManifest().version,
  );
  assert.equal(
    await page.locator("header .brand-version").innerText(),
    "v" + version,
  );
  if (screenshots)
    await page
      .locator(".popup")
      .screenshot({ path: "docs/screenshots/popup.png" });
  const url = urlFor(skus[0]);
  let available = false;
  let enough = false;
  if (!live)
    await browser.route(url, (route) =>
      route.fulfill({
        contentType: "text/html; charset=utf-8",
        body:
          '<script type="application/json">{"isSignedIn":true,"items":[{"id":"sample-01","href":"/redeem/sku/sample-01","denominationTitle":"100,000₫ eGift","price":5460,"isDisabled":false}]}</script><main><h1>Digital gift card</h1><div role="radiogroup"><button aria-pressed="true">100,000₫ eGift</button></div><p>5,460 pts</p>' +
          (available
            ? enough
              ? "<button>Redeem now</button>"
              : "<p>In stock</p><p>You need 500 more pts</p><button disabled>Redeem now</button>"
            : "<p>Out of stock</p><button disabled>Redeem now</button>") +
          '<aside aria-busy="true"><span role="progressbar"></span></aside></main>',
      }),
    );
  await button("Add reward").click();
  if (screenshots) {
    await page.setViewportSize({ width: 414, height: 550 });
    await page.locator("dialog").waitFor();
    await page.screenshot({ path: "docs/screenshots/product.png" });
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  await page.locator("dialog input").fill(url);
  await page.locator("dialog .primary").click();
  const state = () =>
    worker.evaluate(
      async () => (await chrome.storage.local.get("state")).state,
    );
  async function checked(after = () => true) {
    for (let a = 0; a < 55; a++) {
      const s = await state();
      if (s.items.length && !s.queue.length && after(s)) return s;
      await page.waitForTimeout(500);
    }
    throw Error("Check timed out");
  }
  let s = await checked();
  console.log(
    target,
    live ? "public page" : "fixture",
    s.items.map((i) => [i.name, i.status, i.label, i.points, i.choices.length]),
    s.events.map((e) => e.kind),
  );
  assert.equal(s.items[0].status, live ? "LOGIN_REQUIRED" : "OUT_OF_STOCK");
  if (live) {
    for (const sku of skus.slice(1)) {
      await button("Add reward").click();
      await page.locator("dialog input").fill(urlFor(sku));
      await page.locator("dialog .primary").click();
      await page.locator(".card").nth(s.items.length).waitFor();
      s = await checked();
    }
    for (const sku of skus) {
      const reward = s.items.find((i) => i.sku === sku);
      console.log(reward.name, reward.label, reward.points, reward.status);
      assert.equal(reward.status, "LOGIN_REQUIRED");
      assert.ok(reward.name && reward.name !== sku);
    }
  } else {
    assert.equal(s.items[0].label, "100,000₫ eGift");
    available = true;
    await button("Check now").click();
    s = await checked((next) => next.items[0].checked > s.items[0].checked);
    assert.equal(s.events.filter((e) => e.kind === "restock").length, 1);
    for (
      let attempt = 0;
      attempt < 20 && !s.events.some((e) => e.kind === "desktop");
      attempt++
    ) {
      await page.waitForTimeout(150);
      s = await state();
    }
    assert.equal(s.events.filter((e) => e.kind === "desktop").length, 1);
    assert.equal(s.items[0].eligibility, "INSUFFICIENT_POINTS");
    assert.equal(s.items[0].status, "AVAILABLE");
    await page
      .locator(".card")
      .getByText("Insufficient points", { exact: true })
      .waitFor();
    enough = true;
    await button("Check now").click();
    s = await checked((next) => next.items[0].checked > s.items[0].checked);
    assert.equal(s.items[0].eligibility, "SUFFICIENT_POINTS");
    assert.equal(s.events.filter((e) => e.kind === "restock").length, 1);
    await page
      .locator(".card")
      .getByText("Enough points", { exact: true })
      .waitFor();
    const robloxUrl = "https://rewards.bing.com/redeem/sku/000499012011";
    let html = await readFile("tests/fixtures/roblox.html", "utf8");
    await browser.route(robloxUrl, (route) =>
      route.fulfill({ contentType: "text/html; charset=utf-8", body: html }),
    );
    await button("Add reward").click();
    await page.locator("dialog input").fill(robloxUrl);
    await page.locator("dialog .primary").click();
    await page.locator(".card").nth(1).waitFor();
    s = await checked();
    const roblox = s.items.find((i) => i.sku === "000499012011");
    console.log(
      roblox.name,
      roblox.label,
      roblox.points,
      roblox.status,
      roblox.reason,
    );
    assert.equal(roblox.status, "AVAILABLE");
    assert.equal(roblox.points, 13200);
    assert.equal(roblox.discount, 200);
    assert.equal(
      roblox.choices.find((o) => o.sku === roblox.sku).points,
      13200,
    );
    assert.equal(
      roblox.choices.find((o) => o.sku === "000499012012").points,
      16750,
    );
    // Simulate a coupon used elsewhere. The price returns to the SKU's
    // ordinary cost on the next page load, without a second restock.
    const card = page.locator(".card").filter({ hasText: roblox.name });
    await card.getByText(/Discount of 200/).waitFor();
    html = html.replace(
      /<div id="cost">[\s\S]*?(?=<button type="button" id="action")/,
      '<p>13,400 pts</p><button type="button">Coupon (0)</button>',
    );
    await card.getByRole("button", { name: "Check now" }).click();
    s = await checked((next) =>
      next.items.some((i) => i.id === roblox.id && i.checked > roblox.checked),
    );
    const full = s.items.find((i) => i.id === roblox.id);
    assert.equal(full.status, "AVAILABLE");
    assert.equal(full.points, 13400);
    assert.equal(full.discount, undefined);
    assert.equal(
      s.events.filter((e) => e.id === roblox.id && e.kind === "price").length,
      1,
    );
    assert.equal(s.events.filter((e) => e.kind === "restock").length, 1);
    await card.getByText(/Discount of 200/).waitFor({ state: "hidden" });
    assert.equal(s.events.filter((e) => e.kind === "desktop").length, 1);
  }
  await page.goto(base + "/dashboard.html#settings");
  await page.getByLabel("Theme").selectOption("dark");
  await page.getByLabel("Language").selectOption("vi");
  await page.getByText("Quản lý dữ liệu").waitFor();
  await page.reload();
  await page.locator('html[data-theme="dark"][lang="vi"]').waitFor();
  if (screenshots)
    await page.screenshot({ path: "docs/screenshots/settings-vi.png" });
  await page.goto(base + "/dashboard.html#watch");
  await page.getByLabel("Chọn tất cả kết quả").click();
  page.on("dialog", (d) => d.accept());
  await page.locator("button").filter({ hasText: /^Xóa$/ }).click();
  await page.getByText("Chưa theo dõi quà nào").waitFor();
  assert.equal((await state()).items.length, 0);
  console.log("Passed");
} finally {
  await browser.close();
}
