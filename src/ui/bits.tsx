import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Check, CircleAlert, Inbox, PackageCheck } from "lucide-react";
import type { Pool, PoolStatus } from "@/data/types";
import { useNow } from "@/lib/useNow";
import { cn, formatNum, timeLeft } from "@/lib/utils";
import { Button } from "./Button";

export function PageHead({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="grid gap-x-10 gap-y-5 pb-8 pt-9 md:grid-cols-[1fr_auto] md:items-end md:pt-14">
      <div>
        <h1 className="display-2">{title}</h1>
        {children && <div className="mt-3 max-w-[62ch] text-soft">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

/** A ruled section with its heading in the margin, like the sheets of a tech pack. */
export function Section({
  title,
  note,
  children,
  id,
  className,
  tour,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
  tour?: string;
}) {
  return (
    <section
      aria-label={title}
      id={id}
      data-tour={tour}
      className={cn("border-t border-edge py-8 md:py-10", className)}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div>
          <h2 className="display-3">{title}</h2>
          {note && <div className="mt-2 max-w-[44ch] text-sm text-soft">{note}</div>}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

const STATUS: Record<PoolStatus, { text: string; mark: ReactNode; tone: string }> = {
  pooling: {
    text: "Gathering buyers",
    mark: <span className="size-2.5 border-[1.5px] border-current" />,
    tone: "text-soft",
  },
  bidding: { text: "Open for bids", mark: <span className="size-2.5 bg-current" />, tone: "text-accent" },
  awarded: { text: "Awarded", mark: <Check className="size-4" strokeWidth={2.6} />, tone: "text-good" },
  delivered: { text: "Sample, finished", mark: <PackageCheck className="size-4" />, tone: "text-soft" },
};
export function Status({ pool, className }: { pool: Pick<Pool, "status" | "closesAt">; className?: string }) {
  const closed = (pool.status === "pooling" || pool.status === "bidding") && pool.closesAt <= Date.now();
  const s = closed ? { ...STATUS.pooling, text: "Closed" } : STATUS[pool.status];
  return (
    <span className={cn("inline-flex items-baseline gap-2 whitespace-nowrap text-sm font-medium", s.tone, className)}>
      <span aria-hidden className="grid size-4 place-items-center self-center">
        {s.mark}
      </span>
      {s.text}
    </span>
  );
}

/** Progress as a measuring tape, with the target marked on it. */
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
        {at < 1 && (
          <span className="absolute inset-y-0 w-0.5 bg-on-accent" style={{ left: `${at * 100}%` }} aria-hidden />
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

/** One figure with its name. The name comes second to the number, not above it in small capitals. */
export function Figure({
  value,
  children,
  size = "md",
  className,
}: {
  value: ReactNode;
  children: ReactNode;
  size?: "md" | "lg";
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col-reverse justify-end", className)}>
      <dt className="mt-1 text-sm leading-snug text-soft">{children}</dt>
      <dd
        className={cn(
          "num leading-none",
          size === "lg" ? "text-[clamp(2.4rem,1.9rem+1.8vw,3.4rem)] font-bold" : "text-[1.85rem] font-bold",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="border border-dashed border-edge px-5 py-8 sm:px-8">
      <Inbox className="size-5 text-soft" aria-hidden />
      <p className="mt-3 font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-[52ch] text-[0.9375rem] text-soft">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function Problem({ title, children, onRetry }: { title: string; children?: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="border-l-2 border-bad py-1 pl-4">
      <p className="flex items-center gap-2 font-semibold text-bad">
        <CircleAlert className="size-4 shrink-0" aria-hidden />
        {title}
      </p>
      {children && <p className="mt-1 text-[0.9375rem] text-soft">{children}</p>}
      {onRetry && (
        <Button kind="line" size="sm" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
export const Loading = ({ label, className }: { label: string; className?: string }) => (
  <div role="status" className={cn("space-y-3", className)}>
    <p className="text-sm text-soft">{label}</p>
    <div className="scan h-3 w-full" aria-hidden />
    <div className="scan h-3 w-2/3" aria-hidden />
  </div>
);

/** When rows change order, slide each one from where it was. */
export function useFlip<T extends HTMLElement>(key: string) {
  const ref = useRef<T>(null);
  const was = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const next = new Map<string, number>();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const el of ref.current?.querySelectorAll<HTMLElement>("[data-flip]") ?? []) {
      const id = el.dataset.flip!,
        y = el.offsetTop,
        old = was.current.get(id);
      next.set(id, y);
      if (still) continue;
      if (old !== undefined && old !== y)
        el.animate([{ transform: `translateY(${old - y}px)` }, { transform: "none" }], {
          duration: 420,
          easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
        });
      else if (old === undefined && was.current.size) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
    }
    was.current = next;
  }, [key]);
  return ref;
}
