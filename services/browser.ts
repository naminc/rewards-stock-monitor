import {
  origin,
  skuOf,
  urlFor,
  result,
  type Result,
  type Item,
} from "../core/model";
import { probe } from "./detection";
export function retryAt(value?: string, now = Date.now()) {
  if (!value) return 0;
  const t = /^\d+$/.test(value)
    ? now + Number(value) * 1000
    : Date.parse(value);
  return Number.isFinite(t) && t > now ? Math.min(t, 8640000000000000) : 0;
}
let owned: number | undefined;
let response: { code: number; retry: number } | undefined;
const edge = import.meta.env.BROWSER === "edge";
export function listen() {
  chrome.tabs.onActivated.addListener(({ tabId }) => {
    if (tabId === owned) {
      owned = undefined;
      void chrome.storage.session.remove("tab");
    }
  });
  if (edge) return;
  chrome.webRequest.onHeadersReceived.addListener(
    (d) => {
      if (d.tabId === owned && d.statusCode >= 400)
        response = {
          code: d.statusCode,
          retry: retryAt(
            d.responseHeaders?.find(
              (h) => h.name.toLowerCase() === "retry-after",
            )?.value,
          ),
        };
    },
    { urls: [origin + "/redeem/sku/*"], types: ["main_frame"] },
    ["responseHeaders"],
  );
}
const staging = () =>
  chrome.runtime.getURL(edge ? "reader.html" : "waiting.html");
function allowed(t: chrome.tabs.Tab) {
  const u = t.pendingUrl || t.url;
  // After cross-origin login redirects the URL is withheld by the browser.
  return !t.active && !t.pinned && (!u || u === staging() || !!skuOf(u));
}
export async function cleanup() {
  const { tab } = await chrome.storage.session.get("tab");
  if (typeof tab === "number") {
    const t = await chrome.tabs.get(tab).catch(() => null);
    if (t && allowed(t)) await chrome.tabs.remove(tab).catch(() => {});
    await chrome.storage.session.remove("tab");
  }
  owned = undefined;
}
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function bounded<T>(job: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      job,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error("timeout")), 21000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export async function inspect(
  items: Item[],
  save: (i: Item, r: Result, retry: number) => Promise<boolean>,
  active: (i: Item) => Promise<boolean>,
) {
  response = undefined;
  let id: number | undefined;
  try {
    const tab = await chrome.tabs.create({ active: false, url: staging() });
    id = tab.id;
    if (id === undefined) throw Error();
    owned = id;
    await chrome.storage.session.set({ tab: id });
    if (edge) {
      const end = Date.now() + 8000;
      while (
        (await chrome.tabs.get(id)).status !== "complete" &&
        Date.now() < end
      )
        await delay(200);
      for (const i of items) {
        if (owned !== id) throw Error();
        if (!(await active(i))) continue;
        if (i !== items[0]) await delay(2500);
        const reply = await bounded(
          chrome.runtime.sendMessage({
            type: "readPage",
            sku: i.sku,
            label: i.label,
          }),
        );
        const r = result.parse(reply?.record);
        if (r.sku !== i.sku || (i.label && i.label !== r.label) || owned !== id)
          throw Error();
        if (!(await save(i, r, retryAt(reply.after)))) break;
      }
      return;
    }
    await chrome.tabs.update(id, { url: urlFor(items[0]!.sku) });
    const end = Date.now() + 18000;
    let loaded = false;
    while (owned === id && Date.now() < end) {
      const t = await chrome.tabs.get(id);
      if (!allowed(t)) throw Error();
      if (t.status === "complete" && t.url !== staging() && !t.pendingUrl) {
        loaded = true;
        break;
      }
      await delay(350);
    }
    if (!loaded) throw Error();
    for (const i of items) {
      if (owned !== id) throw Error();
      if (!(await active(i))) continue;
      const t = await chrome.tabs.get(id);
      if (!allowed(t)) throw Error();
      const res = response as { code: number; retry: number } | undefined;
      let r: Result = {
        sku: i.sku,
        group: i.group,
        label: i.label,
        name: "",
        choices: [],
        status: "ERROR",
        blocked: false,
      };
      if (res?.code === 403) r.blocked = true;
      else if (res?.code === 429 || res?.retry) r.status = "RATE_LIMITED";
      else if (res?.code === 401 || (!res && !t.url))
        r.status = "LOGIN_REQUIRED";
      else if (!res && t.url && skuOf(t.url)) {
        const [execution] = await bounded(
          chrome.scripting.executeScript({
            target: { tabId: id },
            func: probe,
            args: [i.sku, i.label, i.group],
          }),
        );
        r = result.parse(execution?.result);
        if (r.sku !== i.sku || (i.label && i.label !== r.label)) throw Error();
      }
      if (owned !== id) throw Error();
      if (!(await save(i, r, res?.retry || 0))) break;
    }
  } finally {
    await cleanup();
  }
}
