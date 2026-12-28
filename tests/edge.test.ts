import { it, expect } from "vitest";
import { probe } from "../services/detection";
import { rewardSnapshot } from "../services/snapshot";
import fixture from "./fixtures/reward.html?raw";
import robloxCoupon from "./fixtures/roblox.html?raw";
function snapshot(signedIn = true, price = 5460, disabled = false) {
  const doc = document.implementation.createHTMLDocument();
  doc.body.innerHTML = '<main></main><div id="S:2">' + fixture + "</div>";
  const script = doc.createElement("script");
  script.type = "application/json";
  script.textContent = JSON.stringify({
    isSignedIn: signedIn,
    items: [
      {
        id: "100",
        group: "100",
        href: "/redeem/sku/100",
        denominationTitle: "100,000₫ eGift",
        price,
        isDisabled: disabled,
      },
    ],
  });
  doc.body.append(script);
  return doc;
}
it("requires corroborating signed-in public page data in the Edge reader", async () => {
  for (const [doc, status] of [
    [snapshot(), "AVAILABLE"],
    [snapshot(false), "LOGIN_REQUIRED"],
    [snapshot(true, 123), "UNKNOWN"],
    [snapshot(true, 5460, true), "UNKNOWN"],
  ] as const)
    expect((await probe("100", "", "100", 0, doc)).status).toBe(status);
});
it("rejects unselected denominations in inert markup", async () => {
  expect(
    (await probe("100", "200,000₫ eGift", "100", 0, snapshot())).status,
  ).toBe("UNKNOWN");
});
it.each([
  [false, true, "", "AVAILABLE"],
  ["$undefined", true, "", "UNKNOWN"],
  ["$undefined", true, "<p>In stock</p>", "AVAILABLE"],
  [false, false, "", "UNKNOWN"],
  [true, true, "", "UNKNOWN"],
  [true, true, "<p>Sold out</p>", "OUT_OF_STOCK"],
  [false, true, "<p>Not available in your region</p>", "REGION_UNAVAILABLE"],
  [false, true, "<p>Sign in to redeem</p>", "LOGIN_REQUIRED"],
  [false, true, "<p>Back soon!</p>", "OUT_OF_STOCK"],
] as const)(
  "checks the signed-in SKU separately from a points restriction (%s, %s, %s)",
  async (isDisabled, isEligible, message, status) => {
    const doc = snapshot();
    const script = doc.querySelector("script")!;
    const data = JSON.parse(script.textContent);
    Object.assign(data.items[0], { isDisabled, isEligible });
    script.textContent = JSON.stringify(data);
    doc.querySelector("#action")!.setAttribute("disabled", "");
    doc.querySelector("[role=status]")!.innerHTML =
      message + "<p>You need 1,200 more points</p>";
    const r = await probe("100", "", "100", 0, doc);
    expect(r.status).toBe(status);
    expect(r.eligibility).toBe(
      ["LOGIN_REQUIRED", "REGION_UNAVAILABLE"].includes(status)
        ? "POINTS_UNKNOWN"
        : "INSUFFICIENT_POINTS",
    );
  },
);
it("does not report stock with a conflicting price, busy action or wrong option even when points are low", async () => {
  const doc = snapshot(true, 500);
  doc.querySelector("#action")!.setAttribute("disabled", "");
  doc.querySelector("[role=status]")!.innerHTML =
    "<p>In stock</p><p>Not enough points</p>";
  expect(await probe("100", "", "100", 0, doc)).toMatchObject({
    status: "UNKNOWN",
    reason: "priceConflict",
  });
  expect(await probe("100", "Other", "100", 0, doc)).toMatchObject({
    status: "UNKNOWN",
    reason: "wrongOption",
  });
  doc.querySelector("#action")!.setAttribute("aria-busy", "true");
  expect(await probe("100", "", "100", 0, doc)).toMatchObject({
    status: "UNKNOWN",
    reason: "stillLoading",
  });
});
it.each([
  ["sample-01", "100,000₫ eGift", "Digital gift card", 5460],
  ["000499012011", "840 Robux", "Roblox Digital Card", 13400],
] as const)(
  "reads English pts with a separate balance and a determinate progressbar for %s",
  async (code, option, title, price) => {
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = `<main><div role="progressbar" aria-valuenow="80">80,000 pts</div>
    <section><h1>${title}</h1><div role="radiogroup"><button aria-pressed="true">${option}</button></div>
    <p>${price.toLocaleString("en-US")}</p><p>pts</p><button>Redeem now</button></section></main>`;
    const payload = JSON.stringify({
      isSignedIn: true,
      items: [
        {
          id: code,
          title,
          href: "/redeem/sku/" + code,
          denominationTitle: option,
          price,
          isDisabled: "$undefined",
          isEligible: true,
        },
      ],
    });
    for (const part of [payload.slice(0, 58), payload.slice(58)]) {
      const script = doc.createElement("script");
      script.textContent =
        "self.__next_f.push(" + JSON.stringify([1, part]) + ")";
      doc.body.append(script);
    }
    expect(await probe(code, "", code, 0, doc)).toMatchObject({
      name: title,
      label: option,
      points: price,
      status: "AVAILABLE",
    });
    doc.querySelector("section")!.setAttribute("aria-busy", "true");
    expect(await probe(code, "", code, 0, doc)).toMatchObject({
      name: title,
      label: option,
      status: "UNKNOWN",
      reason: "stillLoading",
    });
  },
);
it("recognizes explicit restocking without a point price and never infers availability from a disabled action", async () => {
  const doc = snapshot(true, 5460, true);
  doc.querySelector("#price")!.remove();
  doc.querySelector("#action")!.setAttribute("disabled", "");
  expect((await probe("100", "", "100", 0, doc)).status).toBe("UNKNOWN");
  doc.querySelector("[role=status]")!.textContent =
    "So popular we're restocking! Back soon!";
  expect((await probe("100", "", "100", 0, doc)).status).toBe("OUT_OF_STOCK");
});
it("explains why a blank response could not be checked", async () => {
  const doc = document.implementation.createHTMLDocument();
  expect(await probe("100", "", "100", 0, doc)).toMatchObject({
    status: "UNKNOWN",
    reason: "noProduct",
  });
});
const robloxSku = "000499012011";
const checkRoblox = (doc: Document) =>
  probe(robloxSku, "840 Robux", robloxSku, 0, doc);
function robloxSnapshot(price: number) {
  const doc = rewardSnapshot(robloxCoupon);
  const script = doc.querySelector("script")!;
  const data = JSON.parse(script.textContent);
  data.items[0].price = price;
  script.textContent = JSON.stringify(data);
  return doc;
}
it.each([13400, 13200])(
  "counts the 200-point coupon once with SKU price %i",
  async (price) => {
    const doc = robloxSnapshot(price);
    expect(await checkRoblox(doc)).toMatchObject({
      status: "AVAILABLE",
      points: 13200,
      label: "840 Robux",
      choices: [{ points: 13200 }, { points: 16750 }],
    });
    doc.querySelector("#action")!.setAttribute("disabled", "");
    expect((await checkRoblox(doc)).status).toBe("UNKNOWN");
  },
);
it.each([
  "200 pts off 13,000 pts -200 pts : Redemption discount coupon",
  "200 pts off 13,200 pts -300 pts : Redemption discount coupon",
  "200 pts off 16,550 pts -200 pts : Redemption discount coupon",
  "200 pts off -200 pts : Redemption discount coupon",
])("refuses a missing or conflicting final coupon cost: %s", async (markup) => {
  const doc = robloxSnapshot(13400);
  doc.querySelector("#cost")!.textContent = markup;
  expect((await checkRoblox(doc)).status).toBe("UNKNOWN");
});
it("checks Vietnamese coupon text against the same denomination", async () => {
  const doc = robloxSnapshot(13400);
  doc.querySelector("#cost")!.textContent =
    "Giảm 200 điểm 13.200 điểm −200 điểm";
  expect(await checkRoblox(doc)).toMatchObject({
    status: "AVAILABLE",
    points: 13200,
  });
});
it.each([
  "<s>13,400 pts</s><p>13,000</p><p>pts</p><p>Save 400 points</p>",
  "13.400 điểm 13.000 điểm",
  "13,400 13,000 pts",
  "13,000 pts <span>13,000 points</span>",
  "<span>13&#8239;000</span><svg></svg>",
  "Balance: 17,000 pts <div>13,000 pts</div>",
])("resolves the selected Roblox price for %s", async (markup) => {
  const doc = robloxSnapshot(13000);
  doc.querySelector("#cost")!.innerHTML = markup;
  expect(await checkRoblox(doc)).toMatchObject({
    status: "AVAILABLE",
    points: 13000,
    label: "840 Robux",
  });
});
it.each(["16,750 pts", "13,000 pts 16,750 pts", "13,400 pts"])(
  "rejects contradictory costs %s for 840 Robux",
  async (markup) => {
    const doc = robloxSnapshot(13000);
    doc.querySelector("#cost")!.textContent = markup;
    expect(await checkRoblox(doc)).toMatchObject({
      status: "UNKNOWN",
      reason: "priceConflict",
    });
  },
);
it("does not use the account balance as a price even if it equals the required points", async () => {
  const doc = robloxSnapshot(13000);
  doc.querySelector("#cost")!.textContent = "Balance: 13,000 pts";
  expect(await checkRoblox(doc)).toMatchObject({
    status: "UNKNOWN",
    reason: "priceUnclear",
  });
});
it("does not turn a missing price or an unselected option into availability", async () => {
  const doc = robloxSnapshot(13000);
  doc.querySelector("#cost")!.remove();
  expect(await checkRoblox(doc)).toMatchObject({
    status: "UNKNOWN",
    reason: "priceUnclear",
  });
  doc.querySelector("#action")!.setAttribute("disabled", "");
  doc.querySelector("main")!.append("You need 400 more pts");
  expect(await checkRoblox(doc)).toMatchObject({
    status: "UNKNOWN",
    eligibility: "INSUFFICIENT_POINTS",
    reason: "priceUnclear",
  });
  expect(
    (await probe("000499012012", "1050 Robux", "000499012010", 0, doc)).status,
  ).toBe("UNKNOWN");
});
it.each([true, false])(
  "ignores an unrelated loading widget when restocking is %s",
  async (out) => {
    const doc = snapshot(true, 5460, out);
    doc
      .querySelector("h1")!
      .closest("main")!
      .insertAdjacentHTML(
        "beforeend",
        '<aside aria-busy="true"><div role="progressbar"></div></aside>',
      );
    if (out) {
      doc.querySelector("#action")!.setAttribute("disabled", "");
      doc.querySelector("[role=status]")!.textContent =
        "So popular we're restocking! Back soon!";
    }
    expect((await probe("100", "", "100", 0, doc)).status).toBe(
      out ? "OUT_OF_STOCK" : "AVAILABLE",
    );
  },
);
it.each(["#action", "[role=radiogroup]", "main:has(h1)"])(
  "still blocks positive readings when %s is loading",
  async (selector) => {
    const doc = snapshot();
    doc.querySelector(selector)!.setAttribute("aria-busy", "true");
    expect(await probe("100", "", "100", 0, doc)).toMatchObject({
      status: "UNKNOWN",
      reason: "stillLoading",
    });
  },
);
it("blocks a loading indicator inside the action itself", async () => {
  const doc = snapshot();
  doc
    .querySelector("#action")!
    .insertAdjacentHTML("beforeend", '<span role="progressbar"></span>');
  expect(await probe("100", "", "100", 0, doc)).toMatchObject({
    status: "UNKNOWN",
    reason: "stillLoading",
  });
  doc.querySelector("#action")!.setAttribute("disabled", "");
  doc.querySelector("[role=status]")!.textContent =
    "So popular we're restocking! Back soon!";
  expect((await probe("100", "", "100", 0, doc)).status).toBe("OUT_OF_STOCK");
});
it("uses the completed streamed action instead of a loading placeholder", async () => {
  const doc =
    rewardSnapshot(`<main><!--$?--><template id="B:2"></template><div aria-busy="true"></div><!--/$--></main>
    <div hidden id="S:2"><h1>Example gift</h1><div role="radiogroup"><button aria-pressed="true">100</button></div>
    <!--$?--><template id="B:4"></template><button aria-busy="true">Redeem now</button><!--/$--></div>
    <div hidden id="S:4"><p>So popular we're restocking! Back soon!</p><button disabled>Redeem now</button></div>
    <script>throw new Error('must stay inert')</script>`);
  expect(await probe("100", "100", "100", 0, doc)).toMatchObject({
    name: "Example gift",
    status: "OUT_OF_STOCK",
  });
  expect(doc.querySelector("[aria-busy]")).toBeNull();
});
