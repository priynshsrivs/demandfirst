import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { Pool, PoolStatus } from "@/data/types";
import { curve, still, useBump, useGlide, whenSeen } from "@/lib/motion";
import { useNow } from "@/lib/useNow";
import { cn, formatNum, timeLeft } from "@/lib/utils";
import { Button } from "./Button";
import { Alert, Done, Lock, Package, People, Tag, Tray, type Icon } from "./icons";

export function PageHead({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div
      ref={whenSeen}
      className="part grid gap-x-10 gap-y-5 pb-7 pt-8 md:grid-cols-[1fr_auto] md:items-end md:pb-9 md:pt-12 [&+section]:mt-0"
    >
      <div className="cascade">
        <h1 className="display-2">{title}</h1>
        {children && <div className="mt-3 max-w-[60ch] text-[1.125rem] leading-relaxed text-soft">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

/** The highlight behind the chosen one of a group. Choose another, and it slides over. The item needs relative and isolate. */
export const Pill = ({ group, className }: { group: string; className?: string }) => (
  <span ref={useGlide(group)} aria-hidden className={cn("pill absolute inset-0 -z-10 rounded-full", className)} />
);

/** Two smaller topics side by side on wide screens, with sheets of the same height. */
export const Pair = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 lg:grid-cols-2 [&>section]:flex [&>section]:flex-col [&>section>.panel]:grow">
    {children}
  </div>
);

/** One topic: its heading, a line of help, and a white sheet that holds the rest. */
export function Section({
  title,
  note,
  children,
  id,
  className,
  tour,
  bare,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
  tour?: string;
  /** what is inside brings its own sheets */
  bare?: boolean;
}) {
  return (
    <section
      ref={whenSeen}
      aria-label={title}
      id={id}
      data-tour={tour}
      className={cn("part mt-10 md:mt-12", className)}
    >
      <h2 className="display-3">{title}</h2>
      {note && <div className="mt-1.5 max-w-[68ch] text-soft">{note}</div>}
      <div className={cn("mt-4 min-w-0 md:mt-5", bare ? "cascade" : "panel p-4 max-[22.5rem]:p-3 xs:p-5 sm:p-7")}>
        {children}
      </div>
    </section>
  );
}

const STATUS: Record<PoolStatus | "closed", { text: string; icon: Icon; tone: string }> = {
  pooling: { text: "Gathering buyers", icon: People, tone: "bg-tint text-ink" },
  bidding: { text: "Open for bids", icon: Tag, tone: "bg-accent-tint text-ink" },
  awarded: { text: "Awarded", icon: Done, tone: "bg-good-tint text-good [--duo:transparent]" },
  delivered: { text: "Sample, finished", icon: Package, tone: "bg-tint text-ink" },
  closed: { text: "Closed", icon: Lock, tone: "bg-tint text-ink" },
};
export function Status({ pool, className }: { pool: Pick<Pool, "status" | "closesAt">; className?: string }) {
  const closed = (pool.status === "pooling" || pool.status === "bidding") && pool.closesAt <= Date.now();
  const s = STATUS[closed ? "closed" : pool.status];
  return (
    <span className={cn("chip", s.tone, className)}>
      <s.icon />
      {s.text}
    </span>
  );
}

/** How far a pool has come. Past the target, the rest of the bar is marigold. */
export function Tape({
  value,
  target,
  unit,
  className,
}: {
  value: number;
  target: number;
  unit: string;
  className?: string;
}) {
  const max = Math.max(value, target);
  const at = target / max;
  return (
    <div className={className}>
      <div
        className="tape"
        role="progressbar"
        aria-label={`Verified ${unit} against the target`}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${formatNum(value)} of ${formatNum(target)} ${unit}`}
      >
        <i style={{ transform: `scaleX(${value / max})` }} />
        <i style={{ transform: `scaleX(${Math.min(value, target) / max})` }} />
        {at < 1 && (
          <span className="absolute inset-y-0 w-[3px] bg-surface" style={{ left: `${at * 100}%` }} aria-hidden />
        )}
      </div>
    </div>
  );
}

export function Countdown({
  until,
  className,
  prefix = "Closes in",
}: {
  until: number;
  className?: string;
  prefix?: string;
}) {
  const now = useNow(1000);
  const t = timeLeft(until, now);
  return (
    <span className={className}>
      {t.ms === 0 ? (
        "Closed"
      ) : (
        <>
          {prefix} <span className="num">{t.label}</span>
        </>
      )}
    </span>
  );
}

/** A number or a price that others can change. It jumps when they do. */
export function Tally({ children, className }: { children: string; className?: string }) {
  return (
    <span ref={useBump<HTMLSpanElement>(children)} className={cn("num inline-block origin-left", className)}>
      {children}
    </span>
  );
}

/** One figure with its name. The name comes second to the number, not above it in small capitals. */
export function Figure({ value, children, className }: { value: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col-reverse justify-end", className)}>
      <dt className="mt-1 text-[0.9375rem] leading-snug text-soft">{children}</dt>
      <dd className="num text-[1.5rem] font-bold leading-none max-[22.5rem]:text-[1.25rem]">
        {typeof value === "string" ? <Tally>{value}</Tally> : value}
      </dd>
    </div>
  );
}

export function Empty({
  title,
  children,
  action,
  icon: Picture = Tray,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: Icon;
}) {
  return (
    <div className="flex flex-col items-center px-4 py-8 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-tint text-[2rem]">
        <Picture />
      </span>
      <p className="display-4 mt-4">{title}</p>
      {children && <p className="mt-1 max-w-[46ch] text-soft">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
export function Problem({ title, children, onRetry }: { title: string; children?: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="note bg-bad-tint">
      <Alert className="text-bad [--duo:transparent]" />
      <div>
        <p className="font-semibold text-bad">{title}</p>
        {children && <p className="mt-0.5">{children}</p>}
        {onRetry && (
          <Button kind="line" size="sm" className="mt-3" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}
export const Loading = ({ label, className }: { label: string; className?: string }) => (
  <div role="status" className={cn("space-y-3", className)}>
    <p className="text-soft">{label}</p>
    <div className="scan h-3 w-full" aria-hidden />
    <div className="scan h-3 w-2/3" aria-hidden />
  </div>
);

/** When rows change order, slide each one from where it was. */
export function useFlip<T extends HTMLElement>(key: string) {
  const ref = useRef<T>(null);
  const was = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const next = new Map<string, number>(),
      stay = still();
    for (const el of ref.current?.querySelectorAll<HTMLElement>("[data-flip]") ?? []) {
      const id = el.dataset.flip!,
        y = el.offsetTop,
        old = was.current.get(id);
      next.set(id, y);
      if (stay) continue;
      if (old !== undefined && old !== y)
        el.animate([{ transform: `translateY(${old - y}px)` }, { transform: "none" }], {
          duration: 600,
          easing: curve("out"),
        });
      else if (old === undefined && was.current.size) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
    }
    was.current = next;
  }, [key]);
  return ref;
}
