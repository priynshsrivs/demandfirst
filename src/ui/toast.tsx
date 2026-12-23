import { useEffect, useState } from "react";
import { Check, CircleAlert, Info, X } from "lucide-react";

type Kind = "success" | "info" | "error";
interface Item {
  id: number;
  kind: Kind;
  title: string;
  body?: string;
}
let items: Item[] = [];
let serial = 0;
const subs = new Set<(i: Item[]) => void>();
const publish = (next: Item[]) => {
  items = next;
  for (const s of subs) s(items);
};
const push = (kind: Kind) => (title: string, body?: string) =>
  publish([...items.filter((i) => i.title !== title), { id: ++serial, kind, title, body }].slice(-3));
const drop = (id: number) => publish(items.filter((i) => i.id !== id));

export const toast = { success: push("success"), info: push("info"), error: push("error"), clear: () => publish([]) };

const ICON = { success: Check, info: Info, error: CircleAlert };
const TONE = { success: "text-good", info: "text-accent", error: "text-bad" };

function Toast({ item }: { item: Item }) {
  const [held, hold] = useState(false);
  useEffect(() => {
    if (held) return;
    const t = setTimeout(() => drop(item.id), item.kind === "error" ? 9000 : 6000);
    return () => clearTimeout(t);
  }, [held, item]);
  const Icon = ICON[item.kind];
  return (
    <div
      className="toast pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-sm border border-edge bg-surface py-2.5 pl-4 pr-1.5 shadow-lift"
      onPointerEnter={() => hold(true)}
      onPointerLeave={() => hold(false)}
      onFocus={() => hold(true)}
      onBlur={() => hold(false)}
    >
      <Icon className={`mt-1 size-4 shrink-0 ${TONE[item.kind]}`} aria-hidden />
      <div className="min-w-0 flex-1 py-0.5 text-[0.9375rem] leading-snug">
        <p className="font-semibold">{item.title}</p>
        {item.body && <p className="mt-0.5 text-soft">{item.body}</p>}
      </div>
      <button
        type="button"
        onClick={() => drop(item.id)}
        aria-label="Dismiss message"
        className="grid size-9 shrink-0 place-items-center rounded-sm text-soft hover:bg-tint hover:text-ink"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function Toaster() {
  const [list, setList] = useState(items);
  useEffect(() => {
    subs.add(setList);
    return () => void subs.delete(setList);
  }, []);
  // Two live regions that always exist, so screen readers announce what is added to them.
  const calm = list.filter((i) => i.kind !== "error"),
    urgent = list.filter((i) => i.kind === "error");
  return (
    <div className="toasts">
      <div role="alert" className="contents">
        {urgent.map((i) => (
          <Toast key={i.id} item={i} />
        ))}
      </div>
      <div role="status" className="contents">
        {calm.map((i) => (
          <Toast key={i.id} item={i} />
        ))}
      </div>
    </div>
  );
}
