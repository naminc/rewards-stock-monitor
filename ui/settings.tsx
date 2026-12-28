import { useRef, useState } from "react";
import { Download, Upload, Send, Bell } from "lucide-react";
import {
  intervals,
  dump,
  telegram,
  watchlist,
  validBot,
  type Settings,
} from "../core/model";
import { csv } from "../core/history";
import { Toggle, download, useStore } from "./shared";
export function Preferences({
  notifications = false,
}: {
  notifications?: boolean;
}) {
  const { s, t, run, toast } = useStore();
  const c = s.config;
  const file = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState(c.token),
    [chat, setChat] = useState(c.chat);
  const [bot, enable] = useState(c.bot);
  const set = (patch: Partial<Settings>) =>
    run({ type: "settings", patch }, "done");
  function toggle(key: "desktop" | "sound" | "open" | "enabled" | "startup") {
    return (
      <Toggle
        label={key === "open" ? t.auto : t[key]}
        value={c[key]}
        change={(v) => set({ [key]: v })}
      />
    );
  }
  function number(key: "days" | "cooldown") {
    return (
      <label className="row">
        {t[key]}
        <input
          type="number"
          min={key === "days" ? 1 : 0}
          max={key === "days" ? 365 : 1440}
          required
          key={c[key]}
          defaultValue={c[key]}
          onBlur={(e) => {
            if (e.target.validity.valid)
              void set({ [key]: e.target.valueAsNumber });
            else {
              e.target.value = String(c[key]);
              toast("invalid");
            }
          }}
        />
      </label>
    );
  }
  if (notifications)
    return (
      <>
        <section className="prefs">
          <h2>{t.notifications}</h2>
          <p>{t.alertInfo}</p>
          {toggle("desktop")}
          {toggle("sound")}
          {toggle("open")}
          {number("cooldown")}
          <button onClick={() => run({ type: "test" }, "sent")}>
            <Bell />
            {t.test}
          </button>
        </section>
        <section className="prefs">
          <h2>Telegram</h2>
          <p>{t.privacy}</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                bot &&
                (!validBot({ ...c, token, chat }) ||
                  !(await chrome.permissions
                    .request({ origins: [telegram] })
                    .catch(() => false)))
              ) {
                toast("invalidBot");
                return;
              }
              if ((await set({ bot, token, chat })) && !bot) {
                setChat("");
                setToken("");
              }
            }}
          >
            <Toggle label={t.bot} value={bot} change={enable} />
            {bot && (
              <>
                <label>
                  {t.token}
                  <input
                    type="password"
                    autoComplete="off"
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value.trim())}
                  />
                </label>
                <label>
                  {t.chat}
                  <input
                    required
                    value={chat}
                    onChange={(e) => setChat(e.target.value.trim())}
                  />
                </label>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              <button className="primary">{t.save}</button>
              <button
                type="button"
                disabled={
                  !c.bot || !bot || token !== c.token || chat !== c.chat
                }
                onClick={() => run({ type: "testBot" }, "sent")}
              >
                <Send />
                {t.testBot}
              </button>
            </div>
          </form>
        </section>
      </>
    );
  return (
    <>
      <section className="prefs">
        <h2>{t.general}</h2>
        {toggle("enabled")}
        <label className="row">
          {t.interval}
          <select
            value={c.interval}
            onChange={(e) =>
              set({ interval: Number(e.target.value) as Settings["interval"] })
            }
          >
            {intervals.map((v) => (
              <option value={v} key={v}>
                {v} {t.min}
              </option>
            ))}
          </select>
        </label>
        {toggle("startup")}
        <label className="row">
          {t.language}
          <select
            value={c.lang}
            onChange={(e) => set({ lang: e.target.value as Settings["lang"] })}
          >
            <option value="en">English</option>
            <option value="vi">Tiếng Việt</option>
          </select>
        </label>
        <label className="row">
          {t.theme}
          <select
            value={c.theme}
            onChange={(e) =>
              set({ theme: e.target.value as Settings["theme"] })
            }
          >
            {(["system", "light", "dark"] as const).map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
        </label>
      </section>
      <section className="prefs">
        <h2>{t.data}</h2>
        {number("days")}
        <input
          hidden
          type="file"
          accept=".json,application/json"
          ref={file}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              if (f.size > 150000) throw Error();
              await run(
                {
                  type: "import",
                  data: watchlist.parse(JSON.parse(await f.text())),
                },
                "done",
              );
            } catch {
              toast("invalid");
            }
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button onClick={() => file.current?.click()}>
            <Upload />
            {t.import}
          </button>
          <button
            onClick={() =>
              download("watchlist.json", JSON.stringify(dump(s), null, 2))
            }
          >
            <Download />
            {t.export}
          </button>
          <button onClick={() => download("history.csv", csv(s.events))}>
            <Download />
            {t.exportCsv}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["clear", "reset"] as const).map((type) => (
            <button
              key={type}
              className="danger"
              onClick={() =>
                confirm(t[type] + "? " + t.irreversible) &&
                run({ type }, "done")
              }
            >
              {t[type]}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
