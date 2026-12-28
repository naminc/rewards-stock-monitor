import { it, expect, vi, afterEach } from "vitest";
import {
  fresh,
  dump,
  merge,
  migrate,
  initial,
  prune,
  skuOf,
  urlFor,
  minutes,
  type Result,
  type Status,
} from "../core/model";
import { csv, observe, stats } from "../core/history";
import { enqueue } from "../services/scheduler";
import { retryAt } from "../services/browser";
import { sendBot, deliver } from "../services/alerts";
const item = () =>
  fresh({
    sku: "abc123",
    name: "=abc",
    label: "",
    paused: false,
    alerts: true,
    interval: null,
  });
function observation(status: Status, points = 100): Result {
  return {
    status,
    sku: "abc123",
    label: "",
    name: "",
    choices: [],
    blocked: false,
    group: "abc123",
    points,
  };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("allows canonical paths and strips queries", () => {
  expect(skuOf(urlFor("abc") + "?token=123#test")).toBe("abc");
  for (const url of [
    "http://rewards.bing.com/redeem/sku/abc",
    urlFor("../a"),
    urlFor("a%2Fb"),
    urlFor("a/b"),
    urlFor("a").replace(".com", ".com.evil"),
    urlFor("a").replace(".com", ".com@evil.org"),
  ])
    expect(skuOf(url)).toBeNull();
});
it("migrates v0, round trips language/theme, refuses future versions", () => {
  const s = migrate({
    version: 0,
    urls: [urlFor("abc"), urlFor("abc"), "https://evil.org"],
  });
  expect(s.items).toHaveLength(1);
  s.config.theme = "dark";
  s.config.lang = "vi";
  expect(migrate(JSON.parse(JSON.stringify(s))).config).toMatchObject({
    lang: "vi",
    theme: "dark",
  });
  expect(initial("vi-VN").config.lang).toBe("vi");
  expect(() => migrate({ ...s, version: 3 })).toThrow();
});
it("migrates v1 item and history without inventing a restock or losing a known outage", () => {
  const s = initial(),
    i = item();
  s.items = [i];
  observe(s, i, observation("OUT_OF_STOCK"));
  const old = {
    ...s,
    version: 1,
    items: [{ ...i, eligibility: undefined, status: "INSUFFICIENT_POINTS" }],
    events: [
      { ...s.events[0], eligibility: undefined, status: "INSUFFICIENT_POINTS" },
    ],
  };
  const saved = migrate(JSON.parse(JSON.stringify(old)));
  expect(saved.version).toBe(2);
  expect(saved.items[0]).toMatchObject({
    status: "UNKNOWN",
    stock: "OUT_OF_STOCK",
    eligibility: "INSUFFICIENT_POINTS",
  });
  expect(saved.events[0]).toMatchObject({
    status: "UNKNOWN",
    eligibility: "INSUFFICIENT_POINTS",
  });
  expect(stats(saved).count).toBe(0);
  expect(
    observe(saved, saved.items[0]!, {
      ...observation("AVAILABLE"),
      eligibility: "INSUFFICIENT_POINTS",
    }),
  ).toBe("restock");
});
it("alerts once for stock, never for gaining or losing points", () => {
  const s = initial(),
    i = item();
  const available = {
    ...observation("AVAILABLE"),
    eligibility: "INSUFFICIENT_POINTS" as const,
  };
  expect(observe(s, i, available)).toBeUndefined();
  observe(s, i, observation("OUT_OF_STOCK"));
  expect(
    observe(s, i, {
      ...observation("UNKNOWN"),
      eligibility: "INSUFFICIENT_POINTS",
    }),
  ).toBeUndefined();
  expect(i.stock).toBe("OUT_OF_STOCK");
  expect(observe(s, i, available)).toBe("restock");
  s.config.cooldown = 0;
  expect(
    observe(s, i, { ...available, eligibility: "SUFFICIENT_POINTS" }),
  ).toBeUndefined();
  expect(observe(s, i, available)).toBeUndefined();
  expect(stats(s).count).toBe(1);
  expect(csv(s.events)).toContain("INSUFFICIENT_POINTS");
  expect(dump({ ...s, items: [i] }).rewards[0]).not.toHaveProperty(
    "eligibility",
  );
});
it.each(["en", "vi"] as const)(
  "delivers inventory and point eligibility in %s to both channels",
  async (lang) => {
    const s = initial(lang),
      i = item();
    observe(s, i, observation("OUT_OF_STOCK"));
    observe(s, i, {
      ...observation("AVAILABLE"),
      eligibility: "INSUFFICIENT_POINTS",
    });
    const create = vi.fn().mockResolvedValue("notice");
    const request = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
    vi.stubGlobal("chrome", {
      notifications: { create },
      runtime: { getURL: () => "" },
      permissions: { contains: async () => true },
    });
    vi.stubGlobal("fetch", request);
    expect(
      await deliver(
        {
          ...s.config,
          bot: true,
          chat: "123",
          token: "123456:" + "x".repeat(34),
        },
        i,
        "restock",
      ),
    ).toEqual(["desktop", "telegram"]);
    for (const message of [
      create.mock.calls[0]![1].message,
      JSON.parse(request.mock.calls[0]![1].body).text,
    ]) {
      expect(message).toContain(
        lang === "vi" ? "Không đủ điểm" : "Insufficient points",
      );
      expect(message).toContain(lang === "vi" ? "Còn hàng" : "Available");
    }
  },
);
it("exports preferences only and rejects injected keys, bad IDs, duplicate entries", () => {
  const s = initial();
  s.config.token = "secret";
  s.items = [item()];
  const data = dump(s);
  expect(JSON.stringify(data)).not.toContain("secret");
  merge(s, data);
  expect(s.items).toHaveLength(1);
  for (const field of [
    { sku: "../" },
    { image: "https://bad" },
    { status: "AVAILABLE" },
    { label: "bad\u0000data" },
  ])
    expect(() =>
      merge(s, { version: 1, rewards: [{ ...data.rewards[0], ...field }] }),
    ).toThrow();
});
it("requires known transitions, preserves stock through unknowns, cooldown survives restart", () => {
  let s = initial();
  s.items = [item()];
  const run = (status: Status, at: number, points?: number) =>
    observe(s, s.items[0]!, observation(status, points), 0, at * minutes);
  expect(run("AVAILABLE", 1)).toBeUndefined();
  run("OUT_OF_STOCK", 2);
  run("UNKNOWN", 3);
  expect(run("AVAILABLE", 4, 120)).toBe("restock");
  s = migrate(s);
  expect(run("AVAILABLE", 5)).toBeUndefined();
  run("OUT_OF_STOCK", 6);
  expect(run("AVAILABLE", 7)).toBeUndefined();
  expect(stats(s)).toMatchObject({ count: 2, average: 3 * minutes });
  expect(csv(s.events)).toContain("'=abc");
  expect(s.events.some((e) => e.kind === "price")).toBe(true);
  prune(s, 31 * 1440 * minutes);
  expect(s.events).toHaveLength(0);
});
it("restores the ten-minute schedule after two legacy loading readings without losing rate limits", () => {
  const s = initial(),
    i = item();
  s.items = [i];
  const now = Date.now();
  i.checked = now - 11 * minutes;
  i.failures = 2;
  i.next = i.checked + 40 * minutes;
  i.reason = "stillLoading";
  s.hold = now + minutes;
  enqueue(s);
  expect(s.queue).toEqual([]);
  s.hold = 0;
  enqueue(s);
  expect(s.queue).toEqual([i.id]);
  for (let n = 0; n < 2; n++)
    observe(
      s,
      i,
      { ...observation("UNKNOWN"), reason: "stillLoading" },
      0,
      now,
    );
  expect(i.next).toBe(now + 10 * minutes);
  expect(i.success).toBe(0);
});
it("handles backoff, server dates, global throttling and duplicate startup jobs", () => {
  const s = initial(),
    i = item();
  s.items = [i];
  enqueue(s);
  enqueue(s, true);
  expect(s.queue).toEqual([i.id]);
  s.queue = [];
  const now = Date.now();
  observe(s, i, observation("ERROR"), 0, now);
  expect(i.next - now).toBe(20 * minutes);
  const retry = retryAt("7200", now);
  expect(retryAt(new Date(retry).toUTCString(), now)).toBeCloseTo(
    Math.floor(retry / 1000) * 1000,
  );
  observe(s, i, observation("RATE_LIMITED"), retry, now);
  expect(s.hold).toBe(retry);
  enqueue(s, true);
  expect(s.queue).toEqual([]);
});
it("sends only opted-in message fields to Telegram, with cookies disabled", async () => {
  const c = {
    ...initial().config,
    bot: true,
    token: "123456:" + "x".repeat(34),
    chat: "-1234",
  };
  const request = vi.fn(async () => ({
    ok: true,
    json: async () => ({ ok: true }),
  }));
  vi.stubGlobal("fetch", request);
  vi.stubGlobal("chrome", { permissions: { contains: async () => true } });
  await expect(sendBot({ ...c, bot: false }, "test")).rejects.toThrow(
    "invalidBot",
  );
  expect(request).not.toHaveBeenCalled();
  await sendBot(c, "test");
  expect(request).toHaveBeenCalledWith(
    "https://api.telegram.org/bot" + c.token + "/sendMessage",
    expect.objectContaining({
      credentials: "omit",
      redirect: "error",
      body: JSON.stringify({
        chat_id: c.chat,
        text: "test",
        link_preview_options: { is_disabled: true },
      }),
    }),
  );
});
it.each([400, 401, 429, 503])("limits Telegram failures %i", async (status) => {
  vi.useFakeTimers();
  vi.stubGlobal("chrome", { permissions: { contains: async () => true } });
  const fetcher = vi.fn(async () => ({
    status,
    ok: false,
    json: async () => ({ parameters: { retry_after: 2 } }),
  }));
  vi.stubGlobal("fetch", fetcher);
  const c = {
    ...initial().config,
    bot: true,
    token: "123456:" + "x".repeat(34),
    chat: "-1234",
  };
  const rejected = expect(sendBot(c, "test")).rejects.toThrow("invalidBot");
  await vi.runAllTimersAsync();
  await rejected;
  expect(fetcher).toHaveBeenCalledTimes(
    status === 429 || status >= 500 ? 3 : 1,
  );
});
