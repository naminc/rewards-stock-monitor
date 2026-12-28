import { it, expect } from "vitest";
import { fresh, initial, migrate } from "../core/model";
import { observe } from "../core/history";
import { probe } from "../services/detection";
import { rewardSnapshot } from "../services/snapshot";

function quote(
  cost: string,
  {
    sku = "pass",
    price = 5000,
    originalPrice = 5000,
    disabled = false,
    signed = true,
    variable = false,
    message = "",
  } = {},
) {
  const item = {
    id: sku,
    title: "Digital pass",
    href: "/redeem/sku/" + sku,
    price,
    originalPrice,
    isDisabled: disabled,
    isEligible: true,
    isVariable: variable,
  };
  const doc =
    rewardSnapshot(`<script type="application/json">${JSON.stringify({ isSignedIn: signed, items: [item] })}</script>
    <main><h1>Digital pass</h1>${cost}<p>${message}</p>
    <button ${disabled ? "disabled" : ""}>Redeem now</button></main>`);
  return probe(sku, "", sku, 0, doc);
}
const applied =
  "200 pts off <b>4,800</b> pts <del>5,000 pts</del> −200 pts : Redemption discount coupon Coupon (1)";
it("checks the visible intermediate price for a coupon on top of another saving", async () => {
  expect(await quote(applied, { originalPrice: 5500 })).toMatchObject({
    status: "AVAILABLE",
    points: 4800,
    discount: 200,
  });
  expect((await quote(applied.replace("5,000", "6,000"))).status).toBe(
    "UNKNOWN",
  );
});
it("does not assume that a variable award has a fixed price", async () => {
  expect((await quote(applied, { variable: true })).status).toBe("UNKNOWN");
});
const watch = (sku: string) =>
  fresh({
    sku,
    name: sku,
    label: "",
    paused: false,
    interval: null,
    alerts: true,
  });

it("rechecks a shared single-use offer per reward, even across a month boundary and restart", async () => {
  const state = initial();
  state.items = [watch("pass"), watch("code")];
  const time = Date.parse("2026-01-30T00:00:00Z");
  for (const item of state.items) {
    expect(
      observe(state, item, await quote(applied, { sku: item.sku }), 0, time),
    ).toBeUndefined();
    expect(item).toMatchObject({
      points: 4800,
      discount: 200,
      status: "AVAILABLE",
    });
  }
  const restored = migrate(JSON.parse(JSON.stringify(state)));
  for (const item of restored.items) {
    expect(item.discount).toBe(200);
    for (const [day, markup, cost] of [
      [1, "Coupon (0) 5,000 pts", 5000],
      [3, "5,000 pts", 5000],
      [5, applied, 4800],
    ] as const) {
      expect(
        observe(
          restored,
          item,
          await quote(markup, { sku: item.sku }),
          0,
          time + day * 86400000,
        ),
      ).toBeUndefined();
      expect(item.status).toBe("AVAILABLE");
      expect(item.points).toBe(cost);
      expect(item.discount).toBe(cost === 4800 ? 200 : undefined);
    }
  }
  expect(restored.events.filter((e) => e.kind === "price")).toHaveLength(4);
  expect(restored.events.some((e) => e.kind === "restock")).toBe(false);
});
it.each(["5,000 pts", "", "200 pts off", applied, "4,300 pts 4,000 pts"])(
  "keeps a verified sold-out result independent of pricing %s",
  async (cost) => {
    const state = initial(),
      item = watch("pass");
    const out = await quote(cost, {
      disabled: true,
      message: "Back soon!",
      price: 4800,
    });
    expect(out).toMatchObject({ status: "OUT_OF_STOCK", points: 5000 });
    expect(out.discount).toBeUndefined();
    expect(observe(state, item, out)).toBeUndefined();
    expect(observe(state, item, await quote(applied))).toBe("restock");
    expect(observe(state, item, await quote("5,000 pts"))).toBeUndefined();
    expect(state.events.filter((e) => e.kind === "restock")).toHaveLength(1);
  },
);
it.each([
  "Coupon (0)",
  "Coupon already used",
  "Coupon expired",
  "Coupon not applied",
  "Coupon unavailable",
  "Coupon is not available",
  "Coupon out of stock",
  "Phiếu giảm giá đã hết hạn",
  "Mã giảm giá không khả dụng",
  "Mã giảm giá (0)",
])("accepts a visible return to full price after %s", async (inactive) => {
  const full = await quote(inactive + " 5,000 pts", { price: 4800 });
  expect(full).toMatchObject({ status: "AVAILABLE", points: 5000 });
  expect(full.discount).toBeUndefined();
  expect((await quote(inactive + " " + applied, { price: 4800 })).status).toBe(
    "UNKNOWN",
  );
});
it.each([
  "Coupon (1) 5,000 pts",
  "200 pts off 5,000 pts",
  "<span hidden>200 pts off 4,800 pts</span>5,000 pts",
  '<select aria-label="Coupon"><option>200 pts off</option></select>5,000 pts',
  '<fieldset><legend>Discount coupon</legend><input type="radio" checked></fieldset>5,000 pts',
])(
  "does not assume an offered coupon is applied or treat its control as a denomination: %s",
  async (cost) => {
    const r = await quote(cost);
    expect(r).toMatchObject({ status: "AVAILABLE", points: 5000, label: "" });
    expect(r.discount).toBeUndefined();
  },
);
it("uses the discount actually observed in the current offer", async () => {
  expect(await quote("Giảm 350 điểm 4.650 điểm −350 điểm")).toMatchObject({
    status: "AVAILABLE",
    points: 4650,
    discount: 350,
  });
});
it.each([
  "",
  "200 pts off",
  "200 pts off 4,000 pts",
  "Coupon (0) 200 pts off 4,800 pts",
  "200 pts off 4,800 pts -100 pts",
  "<s>5,000 pts</s> Coupon (1)",
  "Balance: 4,800 pts 200 pts off",
])(
  "drops stale reduced prices after inconclusive readings: %s",
  async (cost) => {
    const state = initial(),
      item = watch("pass");
    observe(state, item, await quote(applied));
    expect(observe(state, item, await quote(cost))).toBeUndefined();
    expect(item.status).toBe("UNKNOWN");
    expect(item.points).toBeUndefined();
    expect(item.discount).toBeUndefined();
    expect(item.stock).toBe("AVAILABLE");
    expect(state.events.some((e) => e.kind === "price")).toBe(false);
  },
);
it("does not let valid discounts override eligibility, login or disabled controls", async () => {
  expect((await quote(applied, { disabled: true })).status).toBe("UNKNOWN");
  expect(
    await quote(applied, { disabled: true, message: "Chưa đủ điểm" }),
  ).toMatchObject({
    status: "UNKNOWN",
    eligibility: "INSUFFICIENT_POINTS",
    points: 4800,
    discount: 200,
  });
  const login = await quote(applied, { signed: false });
  expect(login.status).toBe("LOGIN_REQUIRED");
  expect(login.discount).toBeUndefined();
});
