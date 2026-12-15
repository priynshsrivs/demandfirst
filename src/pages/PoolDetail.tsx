import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, BadgeCheck, CheckCircle2, Gavel, Share2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckoutDialog, VerifyDialog } from "@/components/flows";
import { Countdown, EmptyState, Leaderboard, LocationList, PoolIcon, PoolProgress, StatusBadge, TierLadder, VerifiedMeter } from "@/components/pool-bits";
import { actions, awardedQuote, store, useStore } from "@/data/store";
import { PLACE_NAMES } from "@/data/seed";
import { COMMISSION_RATE } from "@/data/types";
import { commonTokens, prettyToken } from "@/lib/clustering";
import { formatINR, formatNum, timeAgo } from "@/lib/utils";
import NotFound from "./NotFound";

export default function PoolDetail() {
  const { id = "" } = useParams();
  const pool = useStore((s) => s.pools.find((p) => p.id === id));
  const demands = useStore((s) => s.demands.filter((d) => d.poolId === id));
  const activity = useStore((s) => s.activity.filter((a) => a.poolId === id).slice(0, 8));
  const membership = useStore((s) => s.memberships.find((m) => m.poolId === id));
  const youMakerId = useStore((s) => s.youMakerId);
  const won = useStore((s) => (pool ? awardedQuote(s, pool) : null));
  const wonMaker = useStore((s) => (won ? s.makers.find((m) => m.id === won.makerId) : null));
  const [joinOpen, setJoinOpen] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [qty, setQty] = useState("1");
  const [city, setCity] = useState("VIT Vellore");

  if (!pool) return <NotFound />;
  const shared = commonTokens(demands.map((d) => d.attrs), 0.34);
  const closed = pool.status === "awarded" || pool.status === "delivered";

  const doJoin = () => {
    const q = Number(qty);
    if (!Number.isInteger(q) || q < 1 || q > 20) { toast.error("Quantity must be 1 to 20."); return; }
    if (!store.get().you.verifiedVia) { setVerifyOpen(true); return; }
    try {
      const d = actions.postDemand({ text: pool.title, budget: pool.maxPrice, quantity: q, city });
      actions.joinPool(pool.id, d.id);
      setJoinOpen(false);
      toast.success("You joined the pool", { description: "You pay nothing until a quote is accepted." });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const share = async () => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: pool.title, url });
      else { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
    } catch {
      /* user cancelled the share sheet */
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link to="/pools" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" aria-hidden />All pools</Link>

      <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-4">
          <PoolIcon icon={pool.icon} className="size-14 [&_svg]:size-6" />
          <div>
            <div className="flex flex-wrap items-center gap-2"><StatusBadge status={pool.status} /><Badge variant="outline">{pool.category}</Badge><VerifiedMeter pool={pool} /></div>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{pool.title}</h1>
            <p className="mt-1 max-w-2xl text-muted-foreground">{pool.summary}</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" onClick={share}><Share2 aria-hidden />Share</Button>
          {membership ? (
            won && !membership.paid ? <Button onClick={() => setCheckout(true)}>Pay {formatINR(won.price * membership.units * (1 + COMMISSION_RATE))}</Button>
              : <Button variant="secondary" disabled><CheckCircle2 aria-hidden />{membership.paid ? "Paid" : "You're in"}</Button>
          ) : (
            <Button onClick={() => setJoinOpen(true)} disabled={closed}>{closed ? "Pool closed" : "Join this pool"}</Button>
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card data-tour="pool-progress">
            <CardHeader className="flex-row items-center justify-between gap-2">
              <CardTitle>Pool progress</CardTitle>
              {pool.status === "delivered" ? <span className="text-sm text-muted-foreground">Delivered</span> : closed ? <span className="text-sm text-success">Quote accepted</span> : <Countdown deadline={pool.deadline} className="text-sm text-muted-foreground" />}
            </CardHeader>
            <CardContent className="space-y-6">
              <PoolProgress pool={pool} />
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  ["Buyers", formatNum(pool.buyers)],
                  ["Units", formatNum(pool.units)],
                  ["Buyers' ceiling", formatINR(pool.maxPrice)],
                  ["Pool value at ceiling", formatINR(pool.units * pool.maxPrice)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-muted/50 p-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-1 font-semibold tabular">{v}</dd></div>
                ))}
              </dl>
              <div>
                <h3 className="mb-2 text-sm font-semibold">Bulk price tiers</h3>
                <TierLadder pool={pool} />
              </div>
            </CardContent>
          </Card>

          <Card data-tour="leaderboard">
            <CardHeader className="flex-row items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2"><Gavel className="size-4 text-primary" aria-hidden />Reverse auction</CardTitle>
              {!closed && <span className="inline-flex items-center gap-1.5 text-xs text-success"><span className="size-2 rounded-full bg-success animate-pulse-ring" aria-hidden />Live</span>}
            </CardHeader>
            <CardContent>
              {won && wonMaker && (
                <div className="mb-4 rounded-lg bg-success/10 p-3 text-sm">
                  <span className="font-medium text-success">Awarded to {wonMaker.name} at {formatINR(won.price)} per unit.</span>{" "}
                  <span className="text-muted-foreground">Buyers pay {formatINR(won.price)} + {formatINR(won.price * COMMISSION_RATE)} platform fee ({COMMISSION_RATE * 100}%) = {formatINR(won.price * (1 + COMMISSION_RATE))}.</span>
                </div>
              )}
              <Leaderboard poolId={pool.id} highlightMakerId={youMakerId} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Why these demands were grouped</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {shared.length > 0 && <div className="flex flex-wrap gap-1.5">{shared.map((t) => <Badge key={t} variant="soft">{prettyToken(t)}</Badge>)}</div>}
              <p className="text-xs text-muted-foreground">Attributes shared by at least a third of sampled demands. Sizes and colours are kept as variants.</p>
              {demands.length ? (
                <ul className="space-y-2">
                  {demands.slice(0, 6).map((d) => (
                    <li key={d.id} className="rounded-lg border p-2.5 text-sm">
                      <p>"{d.text}"</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">{d.mine ? "You" : d.author} · {d.city} · {formatINR(d.budget)} max{(d.verification === "otp" || d.verification === "deposit") && <BadgeCheck className="size-3 text-primary" aria-label="verified" />}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No sample demands yet.</p>
              )}
              {pool.buyers > demands.length && <p className="text-xs text-muted-foreground">Showing {Math.min(6, demands.length)} sample demands of {formatNum(pool.buyers)} buyers.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Users className="size-4 text-primary" aria-hidden />Where the demand is</CardTitle></CardHeader>
            <CardContent><LocationList pool={pool} /></CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Activity</CardTitle></CardHeader>
            <CardContent>
              {activity.length ? (
                <ol className="space-y-3 border-l pl-4">
                  {activity.map((a) => (
                    <li key={a.id} className="relative text-sm">
                      <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-primary" aria-hidden />
                      <p>{a.text}</p>
                      <p className="text-xs text-muted-foreground">{timeAgo(a.at)}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState title="No activity yet" body="Joins, bids and awards appear here in real time." />
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={joinOpen} onOpenChange={setJoinOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Join "{pool.title}"</DialogTitle>
            <DialogDescription>Pledge units at up to {formatINR(pool.maxPrice)} each. You pay only when a quote is accepted.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); doJoin(); }}>
            <div className="space-y-1.5"><Label htmlFor="jq">Units</Label><Input id="jq" type="number" min={1} max={20} value={qty} onChange={(e) => setQty(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="jc">Campus or city</Label><Select id="jc" value={city} onChange={(e) => setCity(e.target.value)}>{PLACE_NAMES.map((p) => <option key={p}>{p}</option>)}</Select></div>
            <Button type="submit" className="sm:col-span-2">Join pool</Button>
          </form>
        </DialogContent>
      </Dialog>
      <VerifyDialog open={verifyOpen} onOpenChange={setVerifyOpen} onVerified={() => { setVerifyOpen(false); doJoin(); }} />
      {checkout && <CheckoutDialog poolId={pool.id} open onOpenChange={(o) => !o && setCheckout(false)} />}
    </div>
  );
}
