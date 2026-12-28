import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  ListChecks,
  History as Clock,
  Bell,
  Settings,
  Info,
  ArrowUpRight,
  Radio,
  PanelLeftOpen,
} from "lucide-react";
import { type State, type Command } from "../core/model";
import { format, type Key } from "../core/locale";
import { read } from "../services/storage";
import { Context, Dialog, Icon, popup, go } from "./shared";
import { Metrics, History, Overview } from "./history";
import { Watch, Actions } from "./watch";
import { Preferences } from "./settings";
import { author, copyright, homepage, license } from "../package.json";
import "./style.css";
const version = chrome.runtime.getManifest().version;
const pages = {
  overview: LayoutDashboard,
  watch: ListChecks,
  history: Clock,
  notifications: Bell,
  settings: Settings,
  about: Info,
};
type Page = keyof typeof pages;
function page() {
  const k = location.hash.slice(1);
  return Object.hasOwn(pages, k) ? (k as Page) : "overview";
}
function App() {
  const [s, set] = useState<State>(),
    [error, fail] = useState(false),
    [view, select] = useState(page),
    [adding, add] = useState(false),
    [notice, show] = useState<Key>();
  const timer = useRef<number>(0);
  const { t, date, ...rest } = format(
    s?.config.lang ?? (navigator.language.startsWith("vi") ? "vi" : "en"),
  );
  function toast(k: Key) {
    show(k);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => show(undefined), 4200);
  }
  async function run(c: Command, success?: Key) {
    const answer = await chrome.runtime.sendMessage(c).catch(() => "failure");
    if (answer !== "ok") {
      toast(answer && Object.hasOwn(t, answer) ? answer : "failure");
      return false;
    }
    if (success) toast(success);
    return true;
  }
  useEffect(() => {
    const load = () => read().then(set, () => fail(true));
    void run({ type: "init" }).then(load);
    chrome.storage.local.onChanged.addListener(load);
    const change = () => select(page());
    window.addEventListener("hashchange", change);
    return () => {
      chrome.storage.local.onChanged.removeListener(load);
      window.removeEventListener("hashchange", change);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = s?.config.theme || "system";
    document.documentElement.lang = s?.config.lang || "en";
  }, [s?.config.lang, s?.config.theme]);
  if (error) return <p role="alert">{t.loadError}</p>;
  if (!s) return <div className="skeleton" />;
  const enabled = s.config.enabled && !s.blocked;
  const brand = (
    <div className="brand">
      <img src="/logo.svg" alt="" />
      <strong>Rewards Stock Monitor</strong>
      {popup && <span className="brand-version">v{version}</span>}
    </div>
  );
  const state = (
    <button
      className={"state " + (enabled ? "AVAILABLE" : "")}
      disabled={s.blocked}
      onClick={() => run({ type: "settings", patch: { enabled: !enabled } })}
    >
      <i />
      {enabled ? t.running : t.stopped}
    </button>
  );
  const feedback = notice && (
    <div role="status" className="toast">
      {t[notice]}
    </div>
  );
  return (
    <Context.Provider
      value={{
        t,
        date,
        ...rest,
        s,
        run,
        toast,
        add: () => {
          show(undefined);
          add(true);
        },
      }}
    >
      <div className={popup ? "popup" : "shell"}>
        {popup ? (
          <header className="row">
            <div>
              {brand}
              {state}
            </div>
            <div className="flex">
              <Icon
                icon={PanelLeftOpen}
                title={t.dashboard}
                onClick={() => go("overview")}
              />
              <Icon
                icon={Settings}
                title={t.settings}
                onClick={() => go("settings")}
              />
            </div>
          </header>
        ) : (
          <aside>
            {brand}
            <nav>
              {(Object.keys(pages) as Page[]).map((key) => {
                const Icon = pages[key];
                return (
                  <a
                    key={key}
                    href={"#" + key}
                    aria-current={view === key ? "page" : undefined}
                  >
                    <Icon />
                    {t[key]}
                  </a>
                );
              })}
            </nav>
            <div className="sidefoot">
              {state}
              <p>{t.browser}</p>
            </div>
          </aside>
        )}
        <main>
          {!popup && (
            <header className="row flex-wrap">
              <h1>{t[view]}</h1>
              {(view === "overview" || view === "watch") && <Actions />}
            </header>
          )}
          {s.blocked && (
            <section role="alert">
              {t.blocked}{" "}
              <button onClick={() => run({ type: "unblock" })}>
                {t.unblock}
              </button>
            </section>
          )}
          {s.hold > Date.now() && (
            <section role="alert">
              {t.waiting} {date(s.hold)}
            </section>
          )}
          {popup ? (
            <>
              <Metrics />
              <Actions />
              <Watch />
            </>
          ) : view === "overview" ? (
            <Overview />
          ) : view === "watch" ? (
            <Watch />
          ) : view === "history" ? (
            <History />
          ) : view === "about" ? (
            <section className="prefs">
              {brand}
              <h2>{t.tag}</h2>
              <p>
                v{version} · {copyright} ·{" "}
                <a
                  className="underline"
                  href="/LICENSE.txt"
                  target="_blank"
                  rel="noreferrer"
                >
                  {license}
                </a>
              </p>
              <p>{t.checkInfo}</p>
              <p>{t.unofficial}</p>
              <footer className="attribution">
                <a href={homepage} target="_blank" rel="noreferrer">
                  {t.developedBy}
                </a>
                <a
                  href="https://github.com/naminc"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub <ArrowUpRight />
                </a>
                <a
                  href="https://github.com/naminc/rewards-stock-monitor"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t.source} <ArrowUpRight />
                </a>
              </footer>
            </section>
          ) : (
            <Preferences key={view} notifications={view === "notifications"} />
          )}
        </main>
        {popup && (
          <footer>
            <button onClick={() => go("overview")}>
              <Radio />
              {t.dashboard}
              <ArrowUpRight />
            </button>
            <p>{t.browser}</p>
            <a href={homepage} target="_blank" rel="noreferrer">
              @{author}
            </a>
          </footer>
        )}
        {adding ? (
          <Dialog title={t.add} close={() => add(false)}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const url = String(new FormData(e.currentTarget).get("url"));
                if (await run({ type: "add", url }, "done")) add(false);
              }}
            >
              <label>
                {t.url}
                <input
                  name="url"
                  type="url"
                  autoFocus
                  required
                  maxLength={2048}
                  placeholder="https://rewards.bing.com/redeem/sku/…"
                />
              </label>
              <p>{t.help}</p>
              <p>{t.checkInfo}</p>
              <button className="primary">{t.add}</button>
            </form>
            {feedback}
          </Dialog>
        ) : (
          feedback
        )}
      </div>
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
