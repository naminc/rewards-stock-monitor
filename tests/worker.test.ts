import { vi, it, expect, beforeEach, afterEach } from "vitest";
import { initial, fresh, urlFor } from "../core/model";
import { cleanup, inspect } from "../services/browser";
import { drain, enqueue } from "../services/scheduler";
import { read } from "../services/storage";
const sku = "123";
const reward = () =>
  fresh({
    name: "Test",
    sku,
    label: "",
    paused: false,
    interval: null,
    alerts: true,
  });
let store: { state: ReturnType<typeof initial> }, tab: number | undefined;
const remove = vi.fn(async () => {});
const get = vi.fn(async () => ({
  active: false,
  url: urlFor(sku),
  status: "complete",
}));
const create = vi.fn(async () => ({ id: 75 }));
const execute = vi.fn(async () => [
  {
    result: {
      name: "Test",
      sku,
      label: "",
      group: sku,
      status: "AVAILABLE",
      points: 400,
      choices: [],
      blocked: false,
    },
  },
]);
const alarm = vi.fn(async () => {});
beforeEach(() => {
  vi.clearAllMocks();
  store = { state: initial() };
  tab = undefined;
  vi.stubGlobal("chrome", {
    runtime: { getURL: (path: string) => "chrome-extension://example/" + path },
    tabs: { get, create, remove, update: async () => {} },
    alarms: {
      create: alarm,
      clear: async () => {},
      get: async () => undefined,
    },
    scripting: { executeScript: execute },
    storage: {
      session: {
        get: async () => ({ tab }),
        set: async (x: { tab: number }) => {
          tab = x.tab;
        },
        remove: async () => {
          tab = undefined;
        },
      },
      local: {
        get: async () => structuredClone(store),
        set: async (x: typeof store) => {
          store = structuredClone(x);
        },
      },
    },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("recovers a stale temporary tab but leaves a user-activated tab alone", async () => {
  tab = 51;
  await cleanup();
  expect(remove).toHaveBeenCalledWith(51);
  tab = 77;
  get.mockResolvedValueOnce({
    active: true,
    url: urlFor(sku),
    status: "complete",
  });
  await cleanup();
  expect(remove).toHaveBeenCalledTimes(1);
});
it("serializes duplicate wakeups, restores persisted jobs, reuses one tab per family and rearms", async () => {
  store.state.items = [reward(), { ...reward(), sku: "456" }];
  const sample = await execute();
  execute
    .mockResolvedValueOnce(sample)
    .mockResolvedValueOnce([{ result: { ...sample[0]!.result, sku: "456" } }]);
  enqueue(store.state);
  await Promise.all([drain(), drain(), drain()]);
  const saved = await read();
  expect(saved.items.map((i) => i.status)).toEqual(["AVAILABLE", "AVAILABLE"]);
  expect(saved.queue).toEqual([]);
  expect(create).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledWith(75);
  expect(alarm).toHaveBeenCalled();
});
it("closes temporary tabs after an injection failure", async () => {
  execute.mockRejectedValueOnce(Error("offline"));
  await expect(
    inspect(
      [reward()],
      async () => true,
      async () => true,
    ),
  ).rejects.toThrow("offline");
  expect(remove).toHaveBeenCalledWith(75);
});
it("limits page load time and persists failure backoff", async () => {
  vi.useFakeTimers();
  get.mockResolvedValue({ active: false, url: urlFor(sku), status: "loading" });
  store.state.items = [reward()];
  store.state.config.desktop = false;
  enqueue(store.state);
  const job = drain();
  await vi.advanceTimersByTimeAsync(20000);
  await job;
  expect(remove).toHaveBeenCalledWith(75);
  expect(store.state.items[0]?.status).toBe("ERROR");
  expect(store.state.items[0]!.next).toBeGreaterThan(Date.now());
});
