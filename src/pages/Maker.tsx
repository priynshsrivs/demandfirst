import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { BadgeCheck, Factory, Gavel, Lightbulb, Lock, MapPin, Star, TrendingDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Countdown, EmptyState, Leaderboard, PoolIcon, PoolProgress, StatusBadge, VerifiedMeter } from "@/components/pool-bits";
import { actions, poolQuotes, useStore, verifiedShare } from "@/data/store";
import type { Pool, Quote } from "@/data/types";
import { priceToWin, rankQuotes } from "@/lib/ranking";
import { formatINR, formatNum } from "@/lib/utils";

export default function Maker() {
  const s = useStore((x) => x);
  const me = s.makers.find((m) => m.id === s.youMakerId)!;
  const [quoting, setQuoting] = useState<Pool | null>(null);
  const open = s.pools.filter((p) => p.status === "pooling" || p.status === "bidding");
  const verified = open.filter((p) => verifiedShare(p) >= 0.8);
  const myQuotes = s.quotes.filter((q) => q.makerId === me.id);
  const rankOf = (q: Quote) => rankQuotes(poolQuotes(s, q.poolId), s.makers).find((r) => r.quote.id === q.id)?.rank ?? 0;
  const leading = myQuotes.filter((q) => rankOf(q) === 1).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Manufacturer</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Bid on verified demand</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">Every pool below is pre-sold: real, verified buyers with a known ceiling and location. Quote once, bid down if you need to.</p>
        </div>
        <Card className="flex items-center gap-3 p-3">
          <div className="grid size-10 place-items-center rounded-lg bg-muted"><Factory className="size-5" aria-hidden /></div>
          <div className="text-sm">
            <div className="flex items-center gap-1 font-semibold">{me.name}<BadgeCheck className="size-4 text-primary" aria-label="Verified" /></div>
            <div className="text-xs text-muted-foreground">{me.city} · <Star className="inline size-3" aria-hidden /> {me.rating} · {me.completedOrders} orders · {me.plan === "pro" ? "Pro" : "Free"} plan</div>
          </div>
        </Card>
      </div>

      <dl className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ["Verified open pools", formatNum(verified.length)],
          ["Units on offer", formatNum(verified.reduce((a, p) => a + p.units, 0))],
          ["Your live quotes", formatNum(myQuotes.length)],
          ["Ranked #1", formatNum(leading)],
        ].map(([k, v]) => (
          <Card key={k} className="p-4"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-1 font-display text-2xl font-bold tabular">{v}</dd></Card>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="vp" data-tour="maker-pools">
          <h2 id="vp" className="mb-3 text-lg font-semibold">Verified demand pools</h2>
          {verified.length === 0 ? (
            <EmptyState title="No verified pools right now" body="Pools appear here once at least 80% of their buyers pass OTP or deposit verification." />
          ) : (
            <ul className="space-y-4">
              {verified.map((p) => {
                const ranked = rankQuotes(poolQuotes(s, p.id), s.makers);
                const mine = ranked.find((r) => r.maker.id === me.id);
                const best = ranked[0];
                return (
                  <li key={p.id}>
                    <Card className="p-5">
                      <div className="flex flex-wrap items-start gap-3">
                        <PoolIcon icon={p.icon} />
                        <div className="min-w-0 flex-1">
                          <Link to={`/pools/${p.id}`} className="font-semibold hover:underline">{p.title}</Link>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <VerifiedMeter pool={p} />
                            <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden />{p.locations.map((l) => `${l.name} ${l.buyers}`).join(" · ")}</span>
                          </div>
                        </div>
                        <StatusBadge status={p.status} />
                      </div>
                      <div className="mt-4"><PoolProgress pool={p} compact /></div>
                      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                        <div><dt className="text-xs text-muted-foreground">Aggregate units</dt><dd className="font-semibold tabular">{formatNum(p.units)}</dd></div>
                        <div><dt className="text-xs text-muted-foreground">Max price</dt><dd className="font-semibold tabular">{formatINR(p.maxPrice)}</dd></div>
                        <div><dt className="text-xs text-muted-foreground">Leading bid</dt><dd className="font-semibold tabular">{best ? formatINR(best.quote.price) : "None yet"}</dd></div>
                        <div><dt className="text-xs text-muted-foreground">Your rank</dt><dd className="font-semibold tabular">{mine ? `#${mine.rank} of ${ranked.length}` : "Not bidding"}</dd></div>
                      </dl>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                        <Countdown deadline={p.deadline} className="text-xs text-muted-foreground" />
                        <Button size="sm" onClick={() => setQuoting(p)}><Gavel aria-hidden />{mine ? "Bid lower" : "Submit quote"}</Button>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Your quotes</CardTitle></CardHeader>
            <CardContent>
              {myQuotes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No quotes yet. Pick a pool and submit a price at or below the buyers' ceiling.</p>
              ) : (
                <ul className="space-y-3">
                  {myQuotes.map((q) => {
                    const p = s.pools.find((x) => x.id === q.poolId)!;
                    const rank = rankOf(q);
                    return (
                      <li key={q.id} className="rounded-lg border p-3 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <Link to={`/pools/${p.id}`} className="font-medium hover:underline">{p.title}</Link>
                          <Badge variant={rank === 1 ? "success" : "muted"}>#{rank}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground tabular">{q.history.map((h) => formatINR(h.price)).join(" → ")} · {q.deliveryDays} days</p>
                        {p.awardedQuoteId === q.id && <p className="mt-1 text-xs font-medium text-success">Awarded. Production order for {formatNum(p.units)} units.</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2 font-semibold"><Lock className="size-4 text-primary" aria-hidden />Pro plan · ₹1,999 / month</div>
            <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
              <li>See pools 48 hours before they reach target</li>
              <li>Demand-trend reports by campus and category</li>
              <li>Priority placement when scores tie</li>
            </ul>
            <Button asChild variant="outline" size="sm" className="mt-4"><Link to="/pitch">See all plans</Link></Button>
          </Card>
        </aside>
      </div>

      {quoting && <QuoteDialog pool={quoting} onClose={() => setQuoting(null)} />}
    </div>
  );
}

function QuoteDialog({ pool, onClose }: { pool: Pool; onClose: () => void }) {
  const s = useStore((x) => x);
  const me = s.youMakerId;
  const existing = s.quotes.find((q) => q.poolId === pool.id && q.makerId === me);
  const others = poolQuotes(s, pool.id).filter((q) => q.makerId !== me);
  const [price, setPrice] = useState(existing ? String(existing.price - 5) : String(Math.round(pool.maxPrice * 0.85)));
  const [days, setDays] = useState(existing ? String(existing.deliveryDays) : "12");
  const [note, setNote] = useState(existing?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const p = Number(price), d = Number(days);

  const preview = useMemo(() => {
    if (!(p > 0) || !(d > 0)) return null;
    const cand: Quote = { id: "preview", poolId: pool.id, makerId: me, price: p, deliveryDays: d, note: "", createdAt: 0, history: [] };
    const ranked = rankQuotes([...others, cand], s.makers);
    const r = ranked.find((x) => x.quote.id === "preview")!;
    const win = priceToWin({ id: "preview", poolId: pool.id, makerId: me, deliveryDays: d, note: "", createdAt: 0, history: [] }, others, s.makers, pool.maxPrice);
    return { rank: r.rank, of: ranked.length, score: r.score, win };
  }, [p, d, others, s.makers, pool.id, pool.maxPrice, me]);

  const submit = () => {
    try {
      const r = actions.submitQuote(pool.id, p, d, note.trim());
      toast.success(`Quote placed at ${formatINR(p)}`, { description: `You're ranked #${r.rank}. The leaderboard updates live for buyers.` });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{existing ? "Bid lower" : "Submit a quote"} · {pool.title}</DialogTitle>
          <DialogDescription>{formatNum(pool.units)} units · ceiling {formatINR(pool.maxPrice)} · reverse auction: you can only lower a bid.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 md:grid-cols-2">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div className="space-y-1.5">
              <Label htmlFor="qp">Price per unit (₹)</Label>
              <Input id="qp" inputMode="numeric" value={price} onChange={(e) => { setPrice(e.target.value.replace(/[^\d]/g, "")); setError(null); }} aria-invalid={!!error} aria-describedby={error ? "q-err" : undefined} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qd">Delivery (days)</Label>
              <Input id="qd" type="number" min={3} max={60} value={days} onChange={(e) => { setDays(e.target.value); setError(null); }} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qn">Spec note for buyers</Label>
              <Textarea id="qn" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Fabric GSM, print method, packing…" maxLength={160} className="min-h-16" />
            </div>
            {error && <p id="q-err" role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full"><TrendingDown aria-hidden />{existing ? `Lower bid from ${formatINR(existing.price)}` : "Place quote"}</Button>
          </form>
          <div className="space-y-4">
            {preview && (
              <div className="rounded-lg border bg-muted/40 p-4" aria-live="polite">
                <p className="text-xs text-muted-foreground">Predicted position</p>
                <p className="mt-1 font-display text-3xl font-bold tabular">#{preview.rank} <span className="text-base font-normal text-muted-foreground">of {preview.of}</span></p>
                <p className="text-xs text-muted-foreground tabular">score {(preview.score * 100).toFixed(1)}</p>
                <p className="mt-3 flex gap-2 text-sm"><Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />{preview.win ? <>At {d} days delivery you rank #1 at {formatINR(preview.win)} or less.</> : <>At {d} days you can't reach #1 under the ceiling. Offer faster delivery.</>}</p>
              </div>
            )}
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Current leaderboard</p>
              <Leaderboard poolId={pool.id} highlightMakerId={me} compact />
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
