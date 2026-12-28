import {
  telegram,
  urlFor,
  validBot,
  type Settings,
  type Item,
} from "../core/model";
import { format } from "../core/locale";
export async function sendBot(c: Settings, text: string) {
  if (
    !c.bot ||
    !validBot(c) ||
    !(await chrome.permissions.contains({ origins: [telegram] }))
  )
    throw Error("invalidBot");
  for (let attempt = 0; attempt < 3; attempt++) {
    let wait = 1000 * 2 ** attempt;
    try {
      const response = await fetch(
        "https://api.telegram.org/bot" + c.token + "/sendMessage",
        {
          method: "POST",
          redirect: "error",
          credentials: "omit",
          referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(6000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: c.chat,
            text,
            link_preview_options: { is_disabled: true },
          }),
        },
      );
      const body = await response.json();
      if (response.ok && body.ok) return;
      if (response.status === 429) {
        wait = Number(body.parameters?.retry_after ?? 2) * 1000;
        if (!(wait >= 1000 && wait <= 5000)) break;
      } else if (response.status < 500) break;
    } catch {
      /* Never log fetch errors containing the token. */
    }
    if (attempt < 2) await new Promise((r) => setTimeout(r, wait));
  }
  throw Error("invalidBot");
}
export function notify(c: Settings, title: string, message: string, sku = "") {
  return chrome.notifications.create("reward:" + sku, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icon/128.png"),
    title,
    message,
    silent: !c.sound,
  });
}
export async function deliver(
  c: Settings,
  i: Item,
  kind: "restock" | "warning",
) {
  const { t, date, num, amount } = format(c.lang);
  const title = t[kind];
  const message = [
    i.name,
    amount(i.label),
    t[i.status],
    kind === "restock" ? t[i.eligibility] : "",
    i.points != null ? num(i.points) + " " + t.points : "",
    i.discount ? t.discounted + " " + num(i.discount) + " " + t.points : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const url = urlFor(i.sku);
  const details = [
    title,
    message,
    kind === "restock" ? t.previous + " · " + t.OUT_OF_STOCK : "",
    t.detected + " · " + date(i.checked),
    url,
  ]
    .filter(Boolean)
    .join("\n");
  if (kind === "restock" && c.open)
    await chrome.tabs.create({ url }).catch(() => {});
  const results: ("desktop" | "telegram" | "failed")[] = [];
  if (c.desktop)
    results.push(
      await notify(c, title, message, i.sku).then(
        () => "desktop" as const,
        () => "failed" as const,
      ),
    );
  if (c.bot)
    results.push(
      await sendBot(c, details).then(
        () => "telegram" as const,
        () => "failed" as const,
      ),
    );
  return results;
}
