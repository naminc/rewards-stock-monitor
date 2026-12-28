import { chromium } from "playwright-core";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
const dir = resolve(".output/chrome-mv3");
const profile = await mkdtemp(join(tmpdir(), "rewards-qa-"));
let base;
try {
  for (const phase of ["prepare", "restore"]) {
    const context = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: true,
      args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
    });
    try {
      const page = context.pages()[0];
      if (!base) {
        const worker =
          context.serviceWorkers()[0] ||
          (await context.waitForEvent("serviceworker"));
        base = "chrome-extension://" + new URL(worker.url()).host;
      }
      await page.goto(base + "/dashboard.html#settings");
      await page.getByText("Data management").waitFor();
      if (phase === "prepare") {
        await page.getByRole("switch", { name: "Enable monitoring" }).click();
        await page.waitForFunction(
          async () =>
            !(await chrome.storage.local.get("state")).state.config.enabled,
        );
        await page.evaluate(async () => {
          await chrome.runtime.sendMessage({
            type: "add",
            url: "https://rewards.bing.com/redeem/sku/abc",
          });
          const { state } = await chrome.storage.local.get("state");
          state.config.enabled = true;
          state.config.startup = false;
          state.items[0].next = Date.now() + 600000;
          await chrome.storage.local.set({ state });
          await chrome.alarms.clearAll();
        });
      } else {
        await page.waitForFunction(
          async () => !!(await chrome.alarms.get("monitor")),
          undefined,
          { timeout: 10000 },
        );
        const result = await page.evaluate(async () => {
          const { state } = await chrome.storage.local.get("state");
          return [
            state.items[0].next,
            (await chrome.alarms.get("monitor")).scheduledTime,
            state.items[0].checked,
          ];
        });
        assert.equal(result[0], result[1]);
        assert.equal(result[2], 0);
        console.log("Restored persisted watchlist and missing alarm");
      }
    } finally {
      await context.close();
    }
  }
} finally {
  await rm(profile, { recursive: true, force: true });
}
