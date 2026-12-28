import { defineBackground } from "wxt/utils/define-background";
import {
  commands,
  initial,
  merge,
  fresh,
  skuOf,
  same,
  urlFor,
  telegram,
  validBot,
  minutes,
  type Command,
} from "../core/model";
import { messages } from "../core/locale";
import { cleanup, listen } from "../services/browser";
import { transaction, read } from "../services/storage";
import { drain, enqueue, schedule, tick } from "../services/scheduler";
import { notify, sendBot } from "../services/alerts";

async function handle(cmd: Command) {
  if (cmd.type === "test" || cmd.type === "testBot") {
    const c = (await read()).config;
    const t = messages[c.lang];
    if (cmd.type === "test")
      await notify(c, "Rewards Stock Monitor", t.testText);
    else await sendBot(c, t.testText);
    return;
  }
  if (
    cmd.type === "settings" &&
    cmd.patch.bot &&
    !(await chrome.permissions.contains({ origins: [telegram] }))
  )
    throw Error("invalidBot");
  await transaction((s) => {
    const now = Date.now();
    switch (cmd.type) {
      case "init":
        break;
      case "add": {
        const code = skuOf(cmd.url);
        if (!code) throw Error("invalidUrl");
        if (s.items.some((i) => same(i, code, cmd.label || "")))
          throw Error("duplicate");
        if (s.items.length >= 100) throw Error("limit");
        const sibling = s.items.find(
          (i) =>
            i.group === cmd.group &&
            i.choices.some((o) => o.sku === code && o.label === cmd.label),
        );
        const item = fresh({
          sku: code,
          name: sibling?.name || code,
          label: cmd.label || "",
          interval: null,
          alerts: true,
          paused: false,
        });
        if (sibling) {
          item.group = sibling.group;
          item.choices = sibling.choices;
          item.image = sibling.image;
        }
        s.items.push(item);
        break;
      }
      case "import":
        merge(s, cmd.data);
        break;
      case "edit": {
        const i = s.items.find((i) => i.id === cmd.id);
        if (!i) throw Error("invalid");
        Object.assign(i, cmd.patch);
        if ("interval" in cmd.patch && !i.failures)
          i.next = i.checked + (i.interval ?? s.config.interval) * minutes;
        break;
      }
      case "settings": {
        Object.assign(s.config, cmd.patch);
        if (s.config.bot && !validBot(s.config)) throw Error("invalidBot");
        if (!s.config.bot) {
          s.config.token = "";
          s.config.chat = "";
        }
        if (!s.config.enabled) s.queue = [];
        if (cmd.patch.interval)
          for (const i of s.items)
            if (!i.interval && !i.failures)
              i.next = i.checked + s.config.interval * minutes;
        break;
      }
      case "reset":
        Object.assign(s, initial());
        break;
      case "clear":
        s.events = [];
        break;
      case "unblock":
        s.blocked = false;
        for (const i of s.items) i.next = 0;
        break;
      case "check":
        if (s.blocked || s.hold > now || !s.config.enabled) throw Error("hold");
        for (const i of s.items)
          if (!i.paused && cmd.ids.includes(i.id) && !s.queue.includes(i.id))
            s.queue.push(i.id);
        break;
      default:
        if (!("ids" in cmd)) break;
        s.queue = s.queue.filter((id) => !cmd.ids.includes(id));
        if (cmd.type === "remove")
          s.items = s.items.filter((i) => !cmd.ids.includes(i.id));
        else
          for (const i of s.items)
            if (cmd.ids.includes(i.id)) {
              i.paused = cmd.type === "pause";
              if (!i.paused) i.next = 0;
            }
    }
    if (cmd.type !== "init") enqueue(s);
  });
  if (
    cmd.type === "reset" ||
    (cmd.type === "settings" && cmd.patch.bot === false)
  )
    await chrome.permissions.remove({ origins: [telegram] });
  void drain();
}
export default defineBackground(() => {
  listen();
  const ready = (async () => {
    await chrome.storage.local.setAccessLevel({
      accessLevel: "TRUSTED_CONTEXTS",
    });
    await cleanup();
    await transaction((s) => enqueue(s));
    await schedule();
  })();
  void ready.then(() => drain());
  chrome.runtime.onStartup.addListener(
    () =>
      void ready.then(() => transaction((s) => enqueue(s, true))).then(drain),
  );
  chrome.runtime.onInstalled.addListener(() => void ready.then(schedule));
  chrome.alarms.onAlarm.addListener((a) => {
    if (a.name === tick)
      void ready.then(() => transaction((s) => enqueue(s))).then(drain);
  });
  chrome.runtime.onMessage.addListener((raw, sender, reply) => {
    if (
      sender.id !== chrome.runtime.id ||
      !["popup.html", "dashboard.html"].some(
        (page) => sender.url?.split(/[?#]/)[0] === chrome.runtime.getURL(page),
      )
    )
      return false;
    const parsed = commands.safeParse(raw);
    if (!parsed.success) {
      reply("invalid");
      return false;
    }
    ready
      .then(() => handle(parsed.data))
      .then(
        () => reply("ok"),
        (e) =>
          reply(
            [
              "limit",
              "invalid",
              "invalidUrl",
              "invalidBot",
              "duplicate",
              "hold",
            ].includes(e.message)
              ? e.message
              : "failure",
          ),
      );
    return true;
  });
  chrome.notifications.onClicked.addListener((id) => {
    if (!id.startsWith("reward:")) return;
    const url = urlFor(id.slice(7));
    if (skuOf(url)) void chrome.tabs.create({ url });
    void chrome.notifications.clear(id);
  });
});
