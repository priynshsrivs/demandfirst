import { useEffect, useRef, useState } from "react";
import { still } from "@/lib/motion";
import { Alert, Done, Egg, Info, X } from "./icons";

type Kind = "success" | "info" | "error" | "egg";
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

export const toast = {
  success: push("success"),
  info: push("info"),
  error: push("error"),
  /** for the hidden extras */
  egg: push("egg"),
  clear: () => publish([]),
};

const ICON = { success: Done, info: Info, error: Alert, egg: Egg };
const TONE = {
  success: "text-good [--duo:var(--good-tint)]",
  info: "text-ink",
  error: "text-bad [--duo:var(--bad-tint)]",
  egg: "text-ink",
};

function Toast({ item }: { item: Item }) {
  const [held, hold] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const leave = () => {
    if (still() || !box.current) return drop(item.id);
    const out = box.current.animate({ opacity: 0, transform: "translateY(8px) scale(0.96)" }, 160);
    out.onfinish = () => drop(item.id);
  };
  useEffect(() => {
    if (held) return;
    const t = setTimeout(leave, item.kind === "error" ? 9000 : 6000);
    return () => clearTimeout(t);
  }, [held, item]); // eslint-disable-line react-hooks/exhaustive-deps
  const Icon = ICON[item.kind];
  return (
    <div
      ref={box}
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
        onClick={leave}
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
