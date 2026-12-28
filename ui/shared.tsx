import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { X, type LucideIcon } from "lucide-react";
import { type Command, type State, type Status } from "../core/model";
import { format, type Key } from "../core/locale";
export const popup = location.pathname === "/popup.html";
export const Context = createContext<
  ReturnType<typeof format> & {
    s: State;
    run: (c: Command, success?: Key) => Promise<boolean>;
    toast: (k: Key) => void;
    add: () => void;
  }
>(null!);
export const useStore = () => useContext(Context);
export function Icon({
  icon: Icon,
  title,
  onClick,
  disabled = false,
}: {
  icon: LucideIcon;
  title: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className="icon"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon />
    </button>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useStore();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <Icon icon={X} title={t.close} onClick={close} />
      </div>
      {children}
    </dialog>
  );
}
export function Badge({ status }: { status: Status }) {
  const { t } = useStore();
  return (
    <span className={"badge " + status}>
      <i />
      {t[status]}
    </span>
  );
}
export function download(name: string, content: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], {
      type: name.endsWith("csv") ? "text/csv" : "application/json",
    }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function go(page: string) {
  if (popup)
    void chrome.tabs.create({
      url: chrome.runtime.getURL("dashboard.html") + "#" + page,
    });
  else location.hash = page;
}
export function Toggle({
  label,
  value,
  change,
}: {
  label: string;
  value: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <label className="row">
      {label}
      <input
        role="switch"
        type="checkbox"
        checked={value}
        onChange={(e) => change(e.target.checked)}
      />
    </label>
  );
}
