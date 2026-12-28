import { type State, type Item, type Result, minutes } from "../core/model";
import { observe, log } from "../core/history";
import { inspect } from "./browser";
import { deliver } from "./alerts";
import { transaction, read } from "./storage";
export const tick = "monitor";
export function enqueue(s: State, startup = false) {
  if (!s.config.enabled || s.blocked || s.hold > Date.now()) return;
  for (const i of s.items) {
    // Restore the configured cadence for previously backed-off 1.0.1 readings.
    if (i.status === "UNKNOWN" && i.failures > 0) {
      i.failures = 0;
      i.next = Math.min(
        i.next,
        i.checked + (i.interval ?? s.config.interval) * minutes,
      );
    }
    if (
      !i.paused &&
      ((startup && s.config.startup) || i.next <= Date.now()) &&
      !s.queue.includes(i.id)
    )
      s.queue.push(i.id);
  }
}
export async function schedule() {
  const s = await read();
  const times = s.items.filter((i) => !i.paused).map((i) => i.next);
  if (!s.config.enabled || s.blocked || !times.length) {
    await chrome.alarms.clear(tick);
    return;
  }
  const when = Math.max(
    Date.now() + 30000,
    s.hold,
    s.queue.length ? 0 : Math.min(...times),
  );
  const old = await chrome.alarms.get(tick);
  if (
    !old ||
    old.periodInMinutes !== undefined ||
    old.scheduledTime > when + 1000 ||
    old.scheduledTime < Date.now() - minutes
  )
    await chrome.alarms.create(tick, { when });
}
async function active(i: Item) {
  const s = await read();
  return (
    s.queue.includes(i.id) &&
    !s.blocked &&
    s.config.enabled &&
    s.hold <= Date.now()
  );
}
async function save(item: Item, r: Result, retry: number) {
  const update = await transaction((s) => {
    if (!s.queue.includes(item.id)) return;
    const i = s.items.find((x) => x.id === item.id);
    s.queue = s.queue.filter((id) => id !== item.id);
    if (!i || i.paused || s.blocked || !s.config.enabled) return;
    const kind: "restock" | "warning" | undefined = observe(s, i, r, retry);
    if (s.blocked || s.hold > Date.now()) s.queue = [];
    return { kind, i, c: s.config, more: s.queue.length > 0 };
  });
  if (update?.kind) {
    const channels = await deliver(update.c, update.i, update.kind);
    if (channels.length)
      await transaction((s) => {
        if (s.items.some((i) => i.id === item.id))
          for (const channel of channels) log(s, update.i, channel);
      });
  }
  return update?.more ?? false;
}
let running: Promise<void> | undefined;
export function drain() {
  if (!running)
    running = run().finally(async () => {
      running = undefined;
      await schedule();
    });
  return running;
}
async function run() {
  const deadline = Date.now() + 175000;
  while (Date.now() < deadline) {
    const s = await read();
    const first = s.items.find((i) => s.queue.includes(i.id));
    if (!first || !(await active(first))) break;
    // A recovery alarm survives worker suspension mid-navigation.
    await chrome.alarms.create(tick, {
      when: Date.now() + minutes,
      periodInMinutes: 1,
    });
    const batch = s.items
      .filter((i) => s.queue.includes(i.id) && i.group === first.group)
      .slice(0, 6);
    try {
      await inspect(batch, save, active);
    } catch {
      for (const i of batch)
        if (await active(i))
          await save(
            i,
            {
              sku: i.sku,
              group: i.group,
              name: "",
              label: i.label,
              status: "ERROR",
              choices: [],
              blocked: false,
            },
            0,
          );
    }
    if (!(await read()).queue.length) break;
    await new Promise((r) => setTimeout(r, 2500));
  }
}
