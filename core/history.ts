import {
  type Item,
  type State,
  type Result,
  type Event,
  minutes,
} from "./model";
export function log(
  s: State,
  i: Item,
  kind: Event["kind"],
  at = Date.now(),
  previous?: number,
) {
  s.events.unshift({
    id: i.id,
    label: i.label,
    name: i.name,
    status: i.status,
    eligibility: i.eligibility,
    reason: i.reason,
    points: i.points,
    kind,
    at,
    previous,
  });
}
export function observe(
  s: State,
  i: Item,
  r: Result,
  retry = 0,
  now = Date.now(),
) {
  const before = i.status;
  const priorEligibility = i.eligibility;
  const old =
    i.points ??
    (r.points === undefined
      ? undefined
      : s.events.find((e) => e.id === i.id && e.points !== undefined)?.points);
  const restock = i.stock === "OUT_OF_STOCK" && r.status === "AVAILABLE";
  if (i.name === i.sku && r.name) i.name = r.name;
  if (r.choices.length) {
    i.choices = r.choices;
    i.group = r.group;
  }
  if (r.image) i.image = r.image;
  if (!i.label && r.label) i.label = r.label;
  i.points = r.points;
  i.discount = r.discount;
  i.checked = now;
  i.status = r.status;
  i.eligibility = r.eligibility ?? "POINTS_UNKNOWN";
  i.reason = r.status === "UNKNOWN" ? (r.reason ?? "noStockSignal") : undefined;
  if (i.status === "AVAILABLE" || i.status === "OUT_OF_STOCK")
    i.stock = i.status;
  if (i.status === "AVAILABLE") i.available = now;
  const error = ["ERROR", "RATE_LIMITED", "UNKNOWN"].includes(i.status);
  if (!error && i.status !== "LOGIN_REQUIRED") i.success = now;
  // A successful response with inconclusive markup is not a transport failure.
  i.failures =
    i.status === "ERROR" || i.status === "RATE_LIMITED" ? i.failures + 1 : 0;
  const interval = (i.interval ?? s.config.interval) * minutes;
  const wait = Math.min(
    6 * 60 * minutes,
    interval * 2 ** Math.min(8, i.failures),
  );
  i.next = Math.max(now + wait, retry);
  if (i.status === "RATE_LIMITED" || retry > now)
    s.hold = Math.max(i.next, now + 30 * minutes);
  if (r.blocked) s.blocked = true;
  if (old !== undefined && i.points !== undefined && i.points !== old)
    log(s, i, "price", now, old);
  log(
    s,
    i,
    restock
      ? "restock"
      : error
        ? "error"
        : before === i.status && priorEligibility === i.eligibility
          ? "check"
          : "change",
    now,
  );
  const warning =
    (before !== i.status &&
      ["LOGIN_REQUIRED", "ERROR", "RATE_LIMITED"].includes(i.status)) ||
    r.blocked;
  if (
    i.alerts &&
    (restock || warning) &&
    (restock
      ? !i.lastNotice || now - i.lastNotice >= s.config.cooldown * minutes
      : true)
  ) {
    if (restock) i.lastNotice = now;
    return restock ? "restock" : "warning";
  }
}
export function stats(s: State) {
  const rests = s.events.filter((e) => e.kind === "restock");
  const previous = new Map<string, number>();
  const gaps: number[] = [];
  for (const e of rests) {
    const date = previous.get(e.id);
    if (date) gaps.push(date - e.at);
    previous.set(e.id, e.at);
  }
  return {
    count: rests.length,
    last: rests[0]?.at,
    success: Math.max(0, ...s.items.map((i) => i.success)),
    average: gaps.length ? gaps.reduce((a, b) => a + b) / gaps.length : 0,
  };
}
export function csv(rows: Event[]) {
  const field = (v: unknown) =>
    '"' +
    String(v ?? "")
      .replace(/^([\s]*[=+@-])/, "'$1")
      .replaceAll('"', '""') +
    '"';
  return (
    "\ufeff" +
    [
      "time,item,denomination,event,status,points,previous_points,points_eligibility",
      ...rows.map((e) =>
        [
          new Date(e.at).toISOString(),
          e.name,
          e.label,
          e.kind,
          e.status,
          e.points,
          e.previous,
          e.eligibility,
        ]
          .map(field)
          .join(","),
      ),
    ].join("\r\n")
  );
}
