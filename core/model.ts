import { z } from "zod";
export const origin = "https://rewards.bing.com";
export const telegram = "https://api.telegram.org/*";
export const urlFor = (sku: string) => origin + "/redeem/sku/" + sku;
export function skuOf(input: string) {
  if (
    !/^https:\/\/rewards\.bing\.com\/redeem\/sku\/[a-zA-Z0-9_-]{1,64}\/?(?:[?#][^\s]*)?$/.test(
      input.trim(),
    )
  )
    return null;
  return new URL(input.trim()).pathname.split("/")[3];
}
const sku = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const label = z
  .string()
  .trim()
  .max(120)
  .regex(/^[^\p{Cc}\p{Cf}]*$/u);
const time = z.int().min(0).max(8640000000000000);
export const states = [
  "AVAILABLE",
  "OUT_OF_STOCK",
  "UNKNOWN",
  "LOGIN_REQUIRED",
  "REGION_UNAVAILABLE",
  "RATE_LIMITED",
  "ERROR",
  "CHECKING",
  "PAUSED",
] as const;
const status = z.enum(states);
export type Status = z.infer<typeof status>;
export const eligibilityStates = [
  "SUFFICIENT_POINTS",
  "INSUFFICIENT_POINTS",
  "POINTS_UNKNOWN",
] as const;
const eligibility = z.enum(eligibilityStates);
export const intervals = [5, 10, 15, 30, 60] as const;
const interval = z.union(intervals.map((n) => z.literal(n)));
export const minutes = 60000;
export const settings = z.strictObject({
  enabled: z.boolean(),
  interval,
  startup: z.boolean(),
  lang: z.enum(["en", "vi"]),
  theme: z.enum(["light", "dark", "system"]),
  desktop: z.boolean(),
  sound: z.boolean(),
  open: z.boolean(),
  cooldown: z.int().min(0).max(1440),
  days: z.int().min(1).max(365),
  bot: z.boolean(),
  token: z.string().max(150),
  chat: z.string().max(64),
});
export type Settings = z.infer<typeof settings>;
export const validBot = (s: Settings) =>
  /^\d{5,16}:[a-zA-Z0-9_-]{25,100}$/.test(s.token) &&
  /^(-?\d{1,20}|@[a-zA-Z0-9_]{5,32})$/.test(s.chat);
const choice = z.strictObject({
  sku,
  label,
  points: z.int().nonnegative().optional(),
});
export type Choice = z.infer<typeof choice>;
const reason = z
  .enum([
    "noProduct",
    "stillLoading",
    "wrongOption",
    "priceUnclear",
    "priceConflict",
    "noStockSignal",
    "pointsOnly",
    "missingEvidence",
  ])
  .optional();
export const result = z.object({
  eligibility: eligibility.optional(),
  discount: z.int().positive().optional(),
  reason,
  sku,
  label,
  name: label,
  group: sku,
  points: z.int().nonnegative().optional(),
  image: z
    .string()
    .regex(
      /^https:\/\/bing\.com\/th\?id=OMR\.Redeem\.[a-zA-Z0-9_.-]+&pid=Rewards$/,
    )
    .optional(),
  choices: z.array(choice).max(50),
  status,
  blocked: z.boolean(),
});
export type Result = z.infer<typeof result>;
const watch = z.strictObject({
  sku,
  label,
  name: label.min(1),
  paused: z.boolean(),
  interval: interval.nullable(),
  alerts: z.boolean(),
});
export const watchlist = z.strictObject({
  version: z.literal(1),
  rewards: z.array(watch).max(100),
});
const item = watch.extend({
  eligibility,
  discount: result.shape.discount,
  reason,
  id: z.uuid(),
  group: sku,
  image: result.shape.image,
  choices: result.shape.choices,
  status,
  points: result.shape.points,
  checked: time,
  available: time,
  success: time,
  next: time,
  failures: z.int().nonnegative(),
  lastNotice: time,
  stock: z.enum(["AVAILABLE", "OUT_OF_STOCK"]).optional(),
});
export type Item = z.infer<typeof item>;
const event = z.object({
  eligibility,
  reason,
  id: z.uuid(),
  name: label,
  label,
  at: time,
  status,
  kind: z.enum([
    "change",
    "restock",
    "price",
    "error",
    "desktop",
    "telegram",
    "failed",
    "check",
  ]),
  points: result.shape.points,
  previous: result.shape.points,
});
export type Event = z.infer<typeof event>;
export const schema = z.strictObject({
  version: z.literal(2),
  config: settings,
  items: z.array(item).max(100),
  events: z.array(event).max(3000),
  queue: z.array(z.uuid()).max(100),
  hold: time,
  blocked: z.boolean(),
});
export type State = z.infer<typeof schema>;
const legacyStatus = z.enum([...states, "INSUFFICIENT_POINTS"]);
const legacySchema = schema.extend({
  version: z.literal(1),
  items: z
    .array(item.omit({ eligibility: true }).extend({ status: legacyStatus }))
    .max(100),
  events: z
    .array(event.omit({ eligibility: true }).extend({ status: legacyStatus }))
    .max(3000),
});
export function initial(lang = navigator.language): State {
  return {
    version: 2,
    config: {
      enabled: true,
      interval: 10,
      startup: true,
      lang: lang.toLowerCase().startsWith("vi") ? "vi" : "en",
      theme: "system",
      desktop: true,
      sound: false,
      open: false,
      cooldown: 30,
      days: 30,
      bot: false,
      token: "",
      chat: "",
    },
    items: [],
    events: [],
    queue: [],
    hold: 0,
    blocked: false,
  };
}
export function fresh(w: z.infer<typeof watch>): Item {
  return {
    ...w,
    id: crypto.randomUUID(),
    group: w.sku,
    choices: [],
    status: "UNKNOWN",
    eligibility: "POINTS_UNKNOWN",
    checked: 0,
    available: 0,
    success: 0,
    next: 0,
    failures: 0,
    lastNotice: 0,
  };
}
export function migrate(raw: unknown): State {
  if (raw === undefined) return initial();
  if (raw && typeof raw === "object" && "version" in raw && raw.version === 0) {
    const old = z.object({ urls: z.array(z.string()).max(100) }).parse(raw);
    const s = initial();
    for (const url of old.urls) {
      const code = skuOf(url);
      if (code && !s.items.some((i) => i.sku === code))
        s.items.push(
          fresh({
            sku: code,
            name: code,
            label: "",
            paused: false,
            interval: null,
            alerts: true,
          }),
        );
    }
    return s;
  }
  if (raw && typeof raw === "object" && "version" in raw && raw.version === 1) {
    const old = legacySchema.parse(raw);
    // A past points warning provides no evidence about inventory. Keep
    // the last confirmed stock field intact for transition detection.
    const upgrade = (row: { status: z.infer<typeof legacyStatus> }) =>
      row.status === "INSUFFICIENT_POINTS"
        ? {
            ...row,
            status: "UNKNOWN",
            eligibility: "INSUFFICIENT_POINTS",
            reason: "pointsOnly",
          }
        : { ...row, eligibility: "POINTS_UNKNOWN" };
    return schema.parse({
      ...old,
      version: 2,
      items: old.items.map(upgrade),
      events: old.events.map(upgrade),
    });
  }
  return schema.parse(raw);
}
export function dump(s: State) {
  return {
    version: 1,
    rewards: s.items.map((i) =>
      watch.parse(
        Object.fromEntries(
          Object.keys(watch.shape).map((k) => [k, i[k as keyof Item]]),
        ),
      ),
    ),
  };
}
export function same(i: Item, code: string, value: string) {
  return (
    i.sku === code &&
    (!value ||
      !i.label ||
      value === i.label ||
      i.choices.some(
        (c) =>
          c.sku === code &&
          c.label === value &&
          i.choices.filter((o) => o.sku === code).length === 1,
      ))
  );
}
export function merge(s: State, data: unknown) {
  const { rewards } = watchlist.parse(data);
  for (const w of rewards) {
    if (s.items.some((i) => same(i, w.sku, w.label))) continue;
    if (s.items.length >= 100) throw Error("limit");
    s.items.push(fresh(w));
  }
}
export function prune(s: State, now = Date.now()) {
  s.events = s.events
    .filter((e) => e.at >= now - s.config.days * 1440 * minutes)
    .slice(0, 3000);
}
export const commands = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("add"),
    url: z.string().max(2048),
    label: label.optional(),
    group: sku.optional(),
  }),
  z.strictObject({ type: z.literal("import"), data: watchlist }),
  z.strictObject({
    type: z.literal("edit"),
    id: z.uuid(),
    patch: watch.pick({ name: true, interval: true, alerts: true }).partial(),
  }),
  z.strictObject({
    type: z.enum(["pause", "resume", "remove", "check"]),
    ids: z.array(z.uuid()).max(100),
  }),
  z.strictObject({ type: z.literal("settings"), patch: settings.partial() }),
  z.strictObject({
    type: z.enum(["reset", "clear", "test", "testBot", "unblock", "init"]),
  }),
]);
export type Command = z.infer<typeof commands>;
export function display(s: State, i: Item): Status {
  return s.queue.includes(i.id)
    ? "CHECKING"
    : i.paused || !s.config.enabled || s.blocked
      ? "PAUSED"
      : i.status;
}
export function next(s: State, i: Item) {
  return s.blocked || i.paused || !s.config.enabled
    ? 0
    : Math.max(i.next, s.hold);
}
