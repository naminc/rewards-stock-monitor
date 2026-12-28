import { useState } from "react";
import {
  Clock3,
  ArrowUpRight,
  Download,
  Trash2,
  PackageCheck,
  PackageX,
  Layers3,
} from "lucide-react";
import { csv, stats } from "../core/history";
import { next, type Event } from "../core/model";
import { useStore, Badge, go, popup, download } from "./shared";
import { SearchBox, StatusFilter, Empty } from "./watch";
export function Metrics() {
  const { s, t } = useStore();
  return (
    <section className="metrics">
      {(
        [
          [t.total, Layers3, s.items.length, ""],
          [
            t.AVAILABLE,
            PackageCheck,
            s.items.filter((i) => i.status === "AVAILABLE").length,
            "AVAILABLE",
          ],
          [
            t.OUT_OF_STOCK,
            PackageX,
            s.items.filter((i) => i.status === "OUT_OF_STOCK").length,
            "OUT_OF_STOCK",
          ],
        ] as const
      ).map(([title, Icon, n, key]) => (
        <div key={title} className={key}>
          <div>
            <Icon />
            {title}
          </div>
          <strong>{n}</strong>
        </div>
      ))}
    </section>
  );
}
function Events({ rows, table = false }: { rows: Event[]; table?: boolean }) {
  const { t, date, num, amount } = useStore();
  const kind = (e: Event) =>
    e.kind === "error" && e.reason
      ? t[e.reason]
      : e.kind === "price"
        ? num(e.previous) + " → " + num(e.points) + " " + t.points
        : t[
            e.kind === "desktop"
              ? "delivered"
              : e.kind === "check"
                ? "checked"
                : e.kind
          ];
  if (!rows.length) return <p>{t.noEvents}</p>;
  if (table)
    return (
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {[
                t.date,
                t.reward,
                t.denom,
                t.activity,
                t.status,
                t.eligibility,
                t.required,
              ].map((v) => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((e, i) => (
              <tr key={i}>
                <td>{date(e.at)}</td>
                <td>{e.name}</td>
                <td>{amount(e.label)}</td>
                <td>{kind(e)}</td>
                <td>
                  <Badge status={e.status} />
                </td>
                <td>{t[e.eligibility]}</td>
                <td>{num(e.points)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  return rows.map((e, i) => (
    <div className="event" key={i}>
      <Clock3 />
      <div className="flex-1">
        <h3>
          {e.name}
          {e.label && " · " + amount(e.label)}
        </h3>
        <p>
          {kind(e)} · {date(e.at)}
          {e.eligibility !== "POINTS_UNKNOWN" && " · " + t[e.eligibility]}
        </p>
      </div>
      <Badge status={e.status} />
    </div>
  ));
}
export function Overview() {
  const { s, t, date, num } = useStore();
  const data = stats(s);
  const due = Math.min(...s.items.map((i) => next(s, i)).filter(Boolean));
  return (
    <>
      <Metrics />
      <section className="grid grid-cols-2 gap-5 md:grid-cols-3">
        {[
          [t.success, date(data.success)],
          [t.next, date(isFinite(due) ? due : 0)],
          [t.count, data.count],
          [t.latest, date(data.last)],
          [
            t.avg,
            data.average
              ? num(Math.round(data.average / 60000)) + " " + t.min
              : "—",
          ],
          [t.interval, s.config.interval + " " + t.min],
        ].map(([k, v]) => (
          <div key={k}>
            <p>{k}</p>
            <h3>{v}</h3>
          </div>
        ))}
      </section>
      {!s.items.length && !s.events.length ? (
        <Empty />
      ) : (
        <>
          {[true, false].map((rest) => (
            <section key={String(rest)}>
              <div className="row">
                <h2>{rest ? t.restocks : t.recent}</h2>
                <button onClick={() => go("history")}>
                  {t.view}
                  <ArrowUpRight />
                </button>
              </div>
              <Events
                rows={s.events
                  .filter((e) => !rest || e.kind === "restock")
                  .slice(0, 5)}
              />
            </section>
          ))}
        </>
      )}
      {!popup && <p>{t.recentInfo}</p>}
    </>
  );
}
export function History() {
  const { s, t, run } = useStore();
  const [q, query] = useState(""),
    [status, filter] = useState(""),
    [id, product] = useState(""),
    [start, from] = useState(""),
    [end, to] = useState(""),
    [table, show] = useState(false),
    [limit, set] = useState(50);
  const rows = s.events.filter(
    (e) =>
      (!id || id === e.id) &&
      (!status || status === e.status || status === e.eligibility) &&
      (!start || e.at >= Date.parse(start + "T00:00")) &&
      (!end || e.at <= Date.parse(end + "T23:59:59.999")) &&
      (e.name + " " + e.label).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="filters wrap">
        <SearchBox value={q} change={query} />
        <StatusFilter value={status} change={filter} />
        <select
          value={id}
          aria-label={t.reward}
          onChange={(e) => product(e.target.value)}
        >
          <option value="">{t.products}</option>
          {Array.from(
            new Map(s.events.map((e) => [e.id, e.name + " " + e.label])),
          ).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div className="filters wrap">
        <label>
          {t.from}
          <input
            type="date"
            value={start}
            onChange={(e) => from(e.target.value)}
          />
        </label>
        <label>
          {t.to}
          <input type="date" value={end} onChange={(e) => to(e.target.value)} />
        </label>
      </div>
      <section>
        <div className="row flex-wrap">
          <button onClick={() => show(!table)}>
            {table ? t.timeline : t.table}
          </button>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => download("history.csv", csv(rows))}>
              <Download />
              {t.exportCsv}
            </button>
            <button
              className="danger"
              onClick={() =>
                confirm(t.clear + "? " + t.irreversible) &&
                run({ type: "clear" })
              }
            >
              <Trash2 />
              {t.clear}
            </button>
          </div>
        </div>
        <Events rows={rows.slice(0, limit)} table={table} />
        {rows.length > limit && (
          <button onClick={() => set(limit + 50)}>{t.more}</button>
        )}
      </section>
    </>
  );
}
