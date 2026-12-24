import { useEffect, useState } from "react";
import { Alert, Done, Info, X } from "./icons";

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

const ICON = { success: Done, info: Info, error: Alert };
const TONE = {
  success: "text-good [--duo:var(--good-tint)]",
  info: "text-ink",
  error: "text-bad [--duo:var(--bad-tint)]",
};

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
      className="toast pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-lg bg-surface py-3 pl-4 pr-2 shadow-lift"
      onPointerEnter={() => hold(true)}
      onPointerLeave={() => hold(false)}
      onFocus={() => hold(true)}
      onBlur={() => hold(false)}
    >
      <Icon className={`mt-0.5 size-6 shrink-0 ${TONE[item.kind]}`} />
      <div className="min-w-0 flex-1 py-0.5 leading-snug">
        <p className="font-semibold">{item.title}</p>
        {item.body && <p className="mt-0.5 text-soft">{item.body}</p>}
      </div>
      <button
        type="button"
        onClick={() => drop(item.id)}
        aria-label="Dismiss message"
        className="grid size-9 shrink-0 place-items-center rounded-full text-soft hover:bg-tint hover:text-ink"
      >
        <X className="size-4" />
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
