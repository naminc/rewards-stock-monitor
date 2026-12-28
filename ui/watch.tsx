import { useState } from "react";
import {
  Plus,
  Search,
  RefreshCw,
  ExternalLink,
  Pause,
  Play,
  Pencil,
  Trash2,
  Gift,
  PanelTop,
  ChevronDown,
} from "lucide-react";
import {
  display,
  eligibilityStates,
  intervals,
  next,
  same,
  states,
  urlFor,
  type Item,
} from "../core/model";
import { Badge, Dialog, Icon, Toggle, popup, useStore } from "./shared";

export function Actions() {
  const { s, t, run, add } = useStore();
  const disabled = s.blocked || !s.config.enabled || s.hold > Date.now();
  return (
    <div className="actions">
      <button className="primary" onClick={add}>
        <Plus />
        {t.add}
      </button>
      {popup && (
        <button
          onClick={async () => {
            const [tab] = await chrome.tabs.query({
              active: true,
              currentWindow: true,
            });
            await run({ type: "add", url: tab?.url || "" }, "done");
          }}
        >
          <PanelTop />
          {t.current}
        </button>
      )}
      <button
        disabled={
          disabled || !s.items.some((i) => !i.paused && !s.queue.includes(i.id))
        }
        onClick={() => run({ type: "check", ids: s.items.map((i) => i.id) })}
      >
        <RefreshCw />
        {t.all}
      </button>
    </div>
  );
}
export function Empty() {
  const { t, add } = useStore();
  return (
    <section className="empty">
      <svg className="illustration" viewBox="0 0 160 108" aria-hidden="true">
        <g fill="none" stroke="currentColor">
          <circle cx="80" cy="54" r="50" opacity=".14" />
          <circle cx="80" cy="54" r="38" opacity=".25" />
          <circle cx="80" cy="54" r="27" opacity=".5" strokeDasharray="3 5" />
        </g>
        <path
          fill="currentColor"
          opacity=".12"
          d="M80 54 80 4 A50 50 0 0 1 123 29Z"
        />
        <path stroke="currentColor" d="m80 54 43-25" />
        <g fill="currentColor">
          <circle cx="111" cy="36" r="4" />
          <circle cx="45" cy="70" r="3" />
        </g>
        <Gift x="63" y="37" width="34" height="34" strokeWidth="1.6" />
      </svg>
      <h2>{t.empty}</h2>
      <p>{t.intro}</p>
      {!popup && (
        <button className="primary" onClick={add}>
          <Plus />
          {t.add}
        </button>
      )}
    </section>
  );
}
export function StatusFilter({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const { t } = useStore();
  return (
    <select
      aria-label={t.status}
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      <option value="">{t.any}</option>
      {[...states, ...eligibilityStates].map((k) => (
        <option key={k} value={k}>
          {t[k]}
        </option>
      ))}
    </select>
  );
}
export function SearchBox({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const { t } = useStore();
  return (
    <label className="search">
      <Search />
      <input
        type="search"
        value={value}
        placeholder={t.search}
        aria-label={t.search}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
function Edit({ i, close }: { i: Item; close: () => void }) {
  const { t, run } = useStore();
  const [alerts, setAlerts] = useState(i.alerts);
  return (
    <Dialog title={t.edit} close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          if (
            await run(
              {
                type: "edit",
                id: i.id,
                patch: {
                  name: String(data.get("name")),
                  interval: (Number(data.get("interval")) ||
                    null) as Item["interval"],
                  alerts,
                },
              },
              "done",
            )
          )
            close();
        }}
      >
        <label>
          {t.name}
          <input name="name" required maxLength={120} defaultValue={i.name} />
        </label>
        <label>
          {t.interval}
          <select name="interval" defaultValue={i.interval || ""}>
            <option value="">{t.default}</option>
            {intervals.map((n) => (
              <option key={n} value={n}>
                {n} {t.min}
              </option>
            ))}
          </select>
        </label>
        <Toggle label={t.alerts} value={alerts} change={setAlerts} />
        <button className="primary">{t.save}</button>
      </form>
    </Dialog>
  );
}
export function Watch() {
  const { t, s, num, date, amount, run } = useStore();
  const [q, query] = useState(""),
    [status, filter] = useState(""),
    [selected, set] = useState<string[]>([]),
    [edit, setEdit] = useState<Item>();
  const items = s.items.filter(
    (i) =>
      (!status || display(s, i) === status || i.eligibility === status) &&
      [i.name, i.label, i.sku]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const ids = items.map((i) => i.id).filter((id) => selected.includes(id));
  function action(type: "remove" | "pause" | "resume", keys: string[]) {
    if (
      type !== "remove" ||
      confirm(t.remove + " (" + keys.length + ")? " + t.irreversible)
    )
      void run({ type, ids: keys }).then(() => set([]));
  }
  if (!s.items.length) return <Empty />;
  return (
    <>
      <div className="filters">
        <SearchBox value={q} change={query} />
        <StatusFilter value={status} change={filter} />
      </div>
      {!popup && items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline">
            <input
              type="checkbox"
              checked={ids.length === items.length}
              onChange={(e) =>
                set(e.target.checked ? items.map((i) => i.id) : [])
              }
            />
            {ids.length ? ids.length + " " + t.selected : t.select}
          </label>
          {ids.length > 0 &&
            (["pause", "resume", "remove"] as const).map((k) => (
              <button key={k} onClick={() => action(k, ids)}>
                {t[k]}
              </button>
            ))}
        </div>
      )}
      {!items.length && <p>{t.noMatch}</p>}
      {items.map((i) => {
        const paused = i.paused,
          status = display(s, i);
        const options = i.choices.filter(
          (c) => !s.items.some((w) => same(w, c.sku, c.label)),
        );
        return (
          <section className="card" key={i.id}>
            <div className="flex items-center gap-3">
              {!popup && (
                <input
                  type="checkbox"
                  aria-label={i.name}
                  checked={ids.includes(i.id)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? [...ids, i.id]
                        : ids.filter((id) => id !== i.id),
                    )
                  }
                />
              )}
              <div className="thumb">
                <Gift />
                {i.image && (
                  <img
                    alt=""
                    referrerPolicy="no-referrer"
                    src={i.image}
                    onError={(e) => (e.currentTarget.hidden = true)}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3>{i.name}</h3>
                <p>
                  {[
                    amount(i.label),
                    i.points != null ? num(i.points) + " " + t.points : "",
                    i.discount
                      ? t.discounted + " " + num(i.discount) + " " + t.points
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ") || i.sku}
                </p>
              </div>
              <Badge status={status} />
            </div>
            {i.status === "LOGIN_REQUIRED" && <p>{t.login}</p>}
            {i.checked > 0 && status !== "CHECKING" && (
              <p>{t[i.eligibility]}</p>
            )}
            {status === "UNKNOWN" && i.reason && <p>{t[i.reason]}</p>}
            <div className="row small">
              <span>
                {t.last} {date(i.checked)}
              </span>
              <span>
                {t.next} {date(next(s, i))}
              </span>
            </div>
            <div className="row divider">
              <button
                disabled={
                  paused ||
                  status === "CHECKING" ||
                  !s.config.enabled ||
                  s.blocked ||
                  s.hold > Date.now()
                }
                onClick={() => run({ type: "check", ids: [i.id] })}
              >
                <RefreshCw />
                {t.check}
              </button>
              <div className="flex">
                <Icon
                  icon={ExternalLink}
                  title={t.open}
                  onClick={() =>
                    void chrome.tabs.create({ url: urlFor(i.sku) })
                  }
                />
                <Icon
                  icon={paused ? Play : Pause}
                  title={paused ? t.resume : t.pause}
                  onClick={() => action(paused ? "resume" : "pause", [i.id])}
                />
                <Icon icon={Pencil} title={t.edit} onClick={() => setEdit(i)} />
                <Icon
                  icon={Trash2}
                  title={t.remove}
                  onClick={() => action("remove", [i.id])}
                />
              </div>
            </div>
            <details>
              <summary>
                <ChevronDown />
                {options.length ? t.variants : t.activity}
              </summary>
              <p>
                SKU {i.sku} · {t.available} {date(i.available)}
              </p>
              {i.discount && <p>{t.couponNote}</p>}
              {options.map((c) => (
                <button
                  key={c.label}
                  onClick={() =>
                    run(
                      {
                        type: "add",
                        url: urlFor(c.sku),
                        group: i.group,
                        label: c.label,
                      },
                      "done",
                    )
                  }
                >
                  <Plus />
                  {amount(c.label)}{" "}
                  {c.points ? num(c.points) + " " + t.points : ""}
                </button>
              ))}
            </details>
          </section>
        );
      })}
      {edit && <Edit i={edit} close={() => setEdit(undefined)} />}
    </>
  );
}
