import { probe } from "../../services/detection";
import { rewardSnapshot } from "../../services/snapshot";
import { urlFor, skuOf, type Result } from "../../core/model";
async function load(code: string, label: string) {
  const url = urlFor(code);
  const record: Result = {
    sku: code,
    label,
    name: "",
    group: code,
    status: "ERROR",
    blocked: false,
    choices: [],
  };
  try {
    const response = await fetch(url, {
      credentials: "include",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      redirect: "manual",
      signal: AbortSignal.timeout(16000),
    });
    const after = response.headers.get("Retry-After");
    if (response.status === 403) record.blocked = true;
    else if (response.status === 429 || (!response.ok && after))
      record.status = "RATE_LIMITED";
    else if (response.status === 401 || response.type === "opaqueredirect")
      record.status = "LOGIN_REQUIRED";
    else if (
      response.ok &&
      response.url === url &&
      response.headers.get("Content-Type")?.includes("text/html")
    ) {
      const doc = rewardSnapshot(await response.text());
      return { record: await probe(code, label, code, 0, doc) };
    }
    return { record, after };
  } catch {
    return { record };
  }
}
if (import.meta.env.BROWSER === "edge")
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (
      sender.id !== chrome.runtime.id ||
      sender.tab ||
      (sender.url && sender.url !== chrome.runtime.getURL("background.js")) ||
      message?.type !== "readPage" ||
      typeof message.sku !== "string" ||
      skuOf(urlFor(message.sku)) !== message.sku ||
      typeof message.label !== "string" ||
      message.label.length > 120
    )
      return false;
    load(message.sku, message.label).then(reply);
    return true;
  });
