import { Link } from "react-router-dom";
import { BadgeCheck, Clock, Crown, GlassWater, Keyboard, MapPin, NotebookPen, Package, Shirt, TrendingDown, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card } from "@/components/ui/card";
import { bestQuote, currentTier, useStore, verifiedShare, awardedQuote } from "@/data/store";
import type { Pool, PoolStatus } from "@/data/types";
import { rankQuotes, type RankedQuote } from "@/lib/ranking";
import { cn, formatINR, formatNum, timeLeft } from "@/lib/utils";
import { useNow } from "@/lib/useNow";

const ICONS = { shirt: Shirt, bottle: GlassWater, notebook: NotebookPen, keyboard: Keyboard, package: Package };

export function PoolIcon({ icon, className }: { icon: Pool["icon"]; className?: string }) {
  const I = ICONS[icon] ?? Package;
  return (
    <div className={cn("grid size-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-soft-foreground", className)}>
      <I className="size-5" aria-hidden />
    </div>
  );
}

const STATUS: Record<PoolStatus, { label: string; variant: "soft" | "success" | "warning" | "muted" }> = {
  pooling: { label: "Pooling demand", variant: "soft" },
  bidding: { label: "Target met · bidding", variant: "warning" },
  awarded: { label: "Quote accepted", variant: "success" },
  delivered: { label: "Delivered", variant: "muted" },
};
export function StatusBadge({ status }: { status: PoolStatus }) {
  const s = STATUS[status];
  return <Badge variant={s.variant}>{status === "bidding" && <span className="size-1.5 rounded-full bg-current animate-pulse" />}{s.label}</Badge>;
}

export function Countdown({ deadline, className }: { deadline: number; className?: string }) {
  const now = useNow(1000);
  const t = timeLeft(deadline, now);
  return (
    <span className={cn("inline-flex items-center gap-1 tabular", className)}>
      <Clock className="size-3.5" aria-hidden />
      <span>{t.ms === 0 ? "Bidding closed" : <>Closes in <time dateTime={new Date(deadline).toISOString()}>{t.label}</time></>}</span>
    </span>
  );
}

export function PoolProgress({ pool, compact }: { pool: Pool; compact?: boolean }) {
  const pct = Math.round((pool.units / pool.targetQty) * 100);
  const met = pool.units >= pool.targetQty;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="tabular">
          <span className="font-semibold text-foreground">{formatNum(pool.units)}</span>
          <span className="text-muted-foreground"> / {formatNum(pool.targetQty)} units</span>
        </span>
        <span className={cn("tabular text-xs font-medium", met ? "text-success" : "text-muted-foreground")}>{met ? `Target met · ${pct}%` : `${pct}%`}</span>
      </div>
      <Progress value={pool.units} max={pool.targetQty} tone={met ? "success" : "primary"} label={`${pool.title}: ${pool.units} of ${pool.targetQty} units pledged`} className={compact ? "h-2" : undefined} />
    </div>
  );
}

export function PoolCard({ pool }: { pool: Pool }) {
  const best = useStore((s) => bestQuote(s, pool.id));
  const awarded = useStore((s) => awardedQuote(s, pool));
  const quoteCount = useStore((s) => s.quotes.filter((q) => q.poolId === pool.id).length);
  const { current } = currentTier(pool);
  const price = awarded?.price ?? best?.quote.price ?? current?.price ?? null;
  return (
    <Card className="group relative flex flex-col gap-4 p-5 transition-shadow hover:shadow-md">
      <div className="flex items-start gap-3">
        <PoolIcon icon={pool.icon} />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold leading-snug">
            <Link to={`/pools/${pool.id}`} className="after:absolute after:inset-0 focus-visible:outline-none group-focus-within:underline">
              {pool.title}
            </Link>
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{pool.category} · {pool.locations.map((l) => l.name).slice(0, 3).join(", ")}{pool.locations.length > 3 ? ` +${pool.locations.length - 3}` : ""}</p>
        </div>
        <StatusBadge status={pool.status} />
      </div>
      <PoolProgress pool={pool} compact />
      <dl className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="text-muted-foreground">Buyers</dt>
          <dd className="mt-0.5 font-semibold tabular text-sm">{formatNum(pool.buyers)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Ceiling</dt>
          <dd className="mt-0.5 font-semibold tabular text-sm">{formatINR(pool.maxPrice)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{awarded ? "Final price" : best ? "Best bid" : "Indicative"}</dt>
          <dd className="mt-0.5 font-semibold tabular text-sm text-primary">{price ? formatINR(price) : "—"}</dd>
        </div>
      </dl>
      <div className="mt-auto flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
        {pool.status === "delivered" ? <span>Delivered to {formatNum(pool.buyers)} buyers</span> : <Countdown deadline={pool.deadline} />}
        <span>{quoteCount} {quoteCount === 1 ? "quote" : "quotes"}</span>
      </div>
    </Card>
  );
}

export function TierLadder({ pool }: { pool: Pool }) {
  const { current, next } = currentTier(pool);
  return (
    <div>
      <ol className="grid gap-2" style={{ gridTemplateColumns: `repeat(${pool.tiers.length}, minmax(0, 1fr))` }}>
        {pool.tiers.map((t) => {
          const reached = pool.units >= t.qty;
          const isCurrent = current?.qty === t.qty;
          return (
            <li key={t.qty} className={cn("rounded-lg border p-2.5 text-center transition-colors", isCurrent ? "border-primary bg-accent-soft" : reached ? "bg-muted/60" : "border-dashed")}>
              <div className={cn("text-sm font-semibold tabular", isCurrent ? "text-accent-soft-foreground" : reached ? "text-foreground" : "text-muted-foreground")}>{formatINR(t.price)}</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground tabular">{formatNum(t.qty)}+ units</div>
              {isCurrent && <div className="mt-1 text-[10px] font-medium uppercase tracking-wide text-primary">Current</div>}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
        <TrendingDown className="size-3.5 text-success" aria-hidden />
        {next ? <>{formatNum(next.qty - pool.units)} more units unlock {formatINR(next.price)} per unit.</> : <>Best volume tier reached.</>}
      </p>
    </div>
  );
}

export function Leaderboard({ poolId, highlightMakerId, compact }: { poolId: string; highlightMakerId?: string; compact?: boolean }) {
  const quotes = useStore((s) => s.quotes);
  const makers = useStore((s) => s.makers);
  const pool = useStore((s) => s.pools.find((p) => p.id === poolId));
  const ranked: RankedQuote[] = rankQuotes(quotes.filter((q) => q.poolId === poolId), makers);
  if (!pool) return null;
  if (!ranked.length)
    return (
      <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        No quotes yet. Verified manufacturers see this pool now; the first bid appears here live.
      </div>
    );
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">Supplier ranking for {pool.title}</caption>
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-2 font-medium">#</th>
            <th scope="col" className="py-2 pr-2 font-medium">Manufacturer</th>
            <th scope="col" className="py-2 pr-2 text-right font-medium">Price</th>
            {!compact && <th scope="col" className="hidden py-2 pr-2 text-right font-medium sm:table-cell">Rating</th>}
            {!compact && <th scope="col" className="hidden py-2 pr-2 text-right font-medium sm:table-cell">Delivery</th>}
            <th scope="col" className="py-2 text-right font-medium">Score</th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((r) => {
            const won = pool.awardedQuoteId === r.quote.id;
            const you = r.maker.id === highlightMakerId;
            const prev = r.quote.history.length > 1 ? r.quote.history[r.quote.history.length - 2].price : null;
            return (
              <tr key={r.quote.id} className={cn("border-b last:border-0 transition-colors", r.rank === 1 && "bg-success/6", you && "bg-accent-soft/60")}>
                <td className="py-2.5 pr-2 tabular font-semibold">{r.rank === 1 ? <Crown className="size-4 text-warning" aria-label="Rank 1" /> : r.rank}</td>
                <td className="py-2.5 pr-2">
                  <div className="flex items-center gap-1.5 font-medium">
                    {r.maker.name}
                    {r.maker.verified && <BadgeCheck className="size-3.5 text-primary" aria-label="Verified manufacturer" />}
                    {you && <Badge variant="soft">You</Badge>}
                    {won && <Badge variant="success">Awarded</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground">{r.maker.city}<span className={compact ? "" : "sm:hidden"}> · ★ {r.maker.rating} · {r.quote.deliveryDays} days</span></div>
                </td>
                <td className="py-2.5 pr-2 text-right tabular">
                  <div className="font-semibold">{formatINR(r.quote.price)}</div>
                  {prev && <div className="text-[11px] text-success line-through decoration-muted-foreground/60"><span className="text-muted-foreground">{formatINR(prev)}</span></div>}
                </td>
                {!compact && <td className="hidden py-2.5 pr-2 text-right tabular sm:table-cell">★ {r.maker.rating.toFixed(1)}</td>}
                {!compact && <td className="hidden py-2.5 pr-2 text-right tabular sm:table-cell">{r.quote.deliveryDays} days</td>}
                <td className="py-2.5 text-right tabular">
                  <span title={`price ${r.parts.price.toFixed(3)} + rating ${r.parts.rating.toFixed(3)} + delivery ${r.parts.delivery.toFixed(3)}`}>{(r.score * 100).toFixed(1)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-muted-foreground">Score = 65% price + 20% rating + 15% delivery speed, each normalised against the best bid.</p>
    </div>
  );
}

export function VerifiedMeter({ pool }: { pool: Pool }) {
  const share = verifiedShare(pool);
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", share >= 0.9 ? "text-success" : share >= 0.8 ? "text-warning" : "text-destructive")}>
      <BadgeCheck className="size-3.5" aria-hidden />
      {(share * 100).toFixed(1)}% verified
    </span>
  );
}

export function LocationList({ pool }: { pool: Pool }) {
  const total = pool.locations.reduce((a, l) => a + l.buyers, 0) || 1;
  return (
    <ul className="space-y-2">
      {[...pool.locations].sort((a, b) => b.buyers - a.buyers).map((l) => (
        <li key={l.name} className="text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5 text-muted-foreground" aria-hidden />{l.name}</span>
            <span className="tabular text-muted-foreground"><Users className="mr-1 inline size-3" aria-hidden />{formatNum(l.buyers)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary/70" style={{ width: `${(l.buyers / total) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function EmptyState({ icon: I = Package, title, body, action }: { icon?: React.ComponentType<{ className?: string }>; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-10 text-center">
      <div className="grid size-12 place-items-center rounded-full bg-muted"><I className="size-5 text-muted-foreground" /></div>
      <h3 className="mt-3 font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, body, actions }: { eyebrow?: string; title: string; body?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-wider text-primary">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{title}</h1>
        {body && <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">{body}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
