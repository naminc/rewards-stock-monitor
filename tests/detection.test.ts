// @vitest-environment-options {"url":"https://rewards.bing.com/redeem/sku/100"}
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import html from "./fixtures/reward.html?raw";
import { probe } from "../services/detection";
const first = "100,000₫ eGift",
  second = "200,000₫ eGift";
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = html;
});
afterEach(() => vi.useRealTimers());
async function check(label = first, code = "100") {
  const promise = probe(code, label, code, 2700);
  await vi.advanceTimersByTimeAsync(3000);
  return promise;
}
it.each([
  ["", "", "AVAILABLE"],
  ["", "disabled", "UNKNOWN"],
  ["", "aria-disabled=true", "UNKNOWN"],
  ["So popular we're restocking! Back soon!", "disabled", "OUT_OF_STOCK"],
  ["Tạm hết hàng", "aria-disabled=true", "OUT_OF_STOCK"],
  ["Out of stock", "", "UNKNOWN"],
  ["You don't have enough points", "disabled", "UNKNOWN"],
  ["Chưa đủ điểm", "", "UNKNOWN"],
  ["Chưa đăng nhập", "", "LOGIN_REQUIRED"],
  ["Please sign in", "", "LOGIN_REQUIRED"],
  ["Not available in your region", "", "REGION_UNAVAILABLE"],
  ["Too many requests", "", "RATE_LIMITED"],
])("detects %s / %s as %s", async (msg, attr, status) => {
  document.querySelector("[role=status]")!.textContent = msg;
  if (attr)
    document
      .querySelector("#action")!
      .setAttribute(attr.split("=")[0]!, "true");
  expect((await check()).status).toBe(status);
});
it.each([
  ["<p>In stock</p>", "AVAILABLE"],
  ["<p>Còn hàng!</p>", "AVAILABLE"],
  ["<p>Out of stock</p>", "OUT_OF_STOCK"],
  ["<p>Không còn hàng</p>", "OUT_OF_STOCK"],
  ["<p>In stock</p><p>Out of stock</p>", "UNKNOWN"],
  ["<p>Notify me when back in stock</p>", "UNKNOWN"],
  ["<aside><p>In stock</p></aside>", "UNKNOWN"],
  ["<div><span hidden>In stock</span></div>", "UNKNOWN"],
  ["", "UNKNOWN"],
])(
  "separates inventory from insufficient points for %s",
  async (label, status) => {
    document.querySelector("[role=status]")!.innerHTML =
      label + "<p>Bạn cần thêm 900 điểm</p>";
    document.querySelector("#action")!.setAttribute("aria-disabled", "true");
    expect(await check()).toMatchObject({
      status,
      eligibility: "INSUFFICIENT_POINTS",
    });
  },
);
it("blocks account challenges", async () => {
  document.body.prepend("Verify your account");
  expect(await check()).toMatchObject({ status: "ERROR", blocked: true });
});
it("ignores point warnings in unrelated recommendations", async () => {
  document
    .querySelector("main")!
    .insertAdjacentHTML("beforeend", "<aside>Not enough points</aside>");
  expect(await check()).toMatchObject({
    status: "AVAILABLE",
    eligibility: "SUFFICIENT_POINTS",
  });
});
it("explains an unverified shortage and preserves an independent warning if the price never loads", async () => {
  document.querySelector("[role=status]")!.textContent = "Not enough points";
  document.querySelector("#action")!.setAttribute("disabled", "");
  expect(await check()).toMatchObject({
    status: "UNKNOWN",
    eligibility: "INSUFFICIENT_POINTS",
    reason: "pointsOnly",
  });
  document.querySelector("#price")!.remove();
  expect(await check()).toMatchObject({
    status: "UNKNOWN",
    eligibility: "INSUFFICIENT_POINTS",
    reason: "priceUnclear",
  });
});
it("rejects the wrong SKU and a failed option change", async () => {
  expect((await check(first, "300")).status).toBe("UNKNOWN");
  expect((await check(second)).status).toBe("UNKNOWN");
});
it("requires visible price and ignores hidden messages", async () => {
  document.body.insertAdjacentHTML("afterbegin", "<div hidden>CAPTCHA</div>");
  const r = await check();
  expect(r).toMatchObject({ points: 5460, status: "AVAILABLE", label: first });
  document.querySelector("#price")!.remove();
  expect((await check()).status).toBe("UNKNOWN");
});
it("clears an unconfirmed quote if the page did not settle before timeout", async () => {
  const reading = probe("100", first, "100", 100);
  await vi.advanceTimersByTimeAsync(500);
  expect(await reading).toMatchObject({
    status: "UNKNOWN",
    points: undefined,
    discount: undefined,
  });
});
it("waits for rendering and new option price, never clicks redeem", async () => {
  const action = vi.fn();
  document.querySelector("#action")!.addEventListener("click", action);
  const main = document.querySelector("main")!;
  main.setAttribute("aria-busy", "true");
  setTimeout(() => main.removeAttribute("aria-busy"), 500);
  document
    .querySelector("[aria-pressed=false]")!
    .addEventListener("click", () => {
      document
        .querySelector("[aria-pressed=true]")!
        .setAttribute("aria-pressed", "false");
      document
        .querySelectorAll("[aria-pressed]")[1]!
        .setAttribute("aria-pressed", "true");
      setTimeout(
        () => (document.querySelector("#price")!.textContent = "10.920"),
        400,
      );
    });
  expect(await check(second)).toMatchObject({
    status: "AVAILABLE",
    points: 10920,
    label: second,
  });
  expect(action).not.toHaveBeenCalled();
});
it("does not infer stock from partial rendering or a missing button", async () => {
  document.querySelector("#action")!.remove();
  expect((await check()).status).toBe("UNKNOWN");
  document.querySelector("main")!.setAttribute("aria-busy", "true");
  expect((await check()).status).toBe("UNKNOWN");
});
it("ignores coupon selectors while switching reward options", async () => {
  const coupon = vi.fn();
  const main = document.querySelector("main")!;
  main.insertAdjacentHTML(
    "afterbegin",
    '<select aria-label="Discount coupon"><option>None</option><option>200 pts off</option></select><div role="radiogroup" aria-label="Coupon"><button aria-pressed="true" type="button">Apply</button></div>',
  );
  document.querySelector("select")!.addEventListener("change", coupon);
  document
    .querySelector('[aria-label="Coupon"] button')!
    .addEventListener("click", coupon);
  const options = main.querySelectorAll(
    '[aria-label="Choose an option"] button',
  );
  options[1]!.addEventListener("click", () => {
    options[0]!.setAttribute("aria-pressed", "false");
    options[1]!.setAttribute("aria-pressed", "true");
    document.querySelector("#price")!.parentElement!.innerHTML =
      "200 pts off <del>10,920 pts</del> 10,720 pts";
  });
  expect(await check(second)).toMatchObject({
    label: second,
    status: "AVAILABLE",
    points: 10720,
    discount: 200,
  });
  expect(coupon).not.toHaveBeenCalled();
  expect(document.querySelector("select")!.selectedIndex).toBe(0);
});
it("does not erase a separate stock warning beside a coupon", async () => {
  document.querySelector("[role=status]")!.innerHTML =
    "<span>Coupon (1)</span><p>Out of stock</p>";
  document.querySelector("#action")!.setAttribute("disabled", "");
  expect((await check()).status).toBe("OUT_OF_STOCK");
});
