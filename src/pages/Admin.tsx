import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, BadgeCheck, Brain, Gavel, Loader2, RotateCcw, ShieldAlert, Sparkles, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, StatusBadge } from "@/components/pool-bits";
import { actions, awardedQuote, bestQuote, useStore, verifiedShare } from "@/data/store";
import { COMMISSION_RATE, type DemoState } from "@/data/types";
import { useDemoCommand } from "@/demo/bus";
import { prettyToken } from "@/lib/clustering";
import { getProviderPreference, PROVIDER_LABEL, setProviderPreference, type ProviderPref } from "@/lib/embeddings";
import { runClusteringLab, type LabResult } from "@/lib/match";
import { cn, formatINR, formatNum, timeAgo } from "@/lib/utils";

function economics(s: DemoState) {
  const won = s.pools.filter((p) => p.awardedQuoteId).map((p) => ({ p, q: awardedQuote(s, p)! }));
  const live = won.filter(({ p }) => p.status === "awarded");
  const gmvLive = live.reduce((a, { p, q }) => a + p.units * q.price, 0);
  const historyGmv = s.history.reduce((a, h) => a + h.gmv, 0);
  const historyComm = s.history.reduce((a, h) => a + h.commission, 0);
  const collected = s.memberships.reduce((a, m) => a + (m.paid?.commission ?? 0), 0);
  return { won, live, gmvLive, commLive: gmvLive * COMMISSION_RATE, gmvTotal: historyGmv + gmvLive, commTotal: historyComm + gmvLive * COMMISSION_RATE, collected };
}

export default function Admin() {
  const s = useStore((x) => x);
  const e = economics(s);
  const open = s.pools.filter((p) => p.status === "pooling" || p.status === "bidding");
  const ver = open.reduce((a, p) => ({ otp: a.otp + p.verification.otp, deposit: a.deposit + p.verification.deposit, unverified: a.unverified + p.verification.unverified, flagged: a.flagged + p.verification.flagged }), { otp: 0, deposit: 0, unverified: 0, flagged: 0 });
  const verTotal = ver.otp + ver.deposit + ver.unverified + ver.flagged || 1;
  const cities = new Map<string, number>();
  for (const p of open) for (const l of p.locations) cities.set(l.name, (cities.get(l.name) ?? 0) + l.buyers);
  const cityRows = [...cities.entries()].sort((a, b) => b[1] - a[1]);
  const months = [...s.history, { month: "Dec", gmv: e.gmvLive, commission: e.commLive }];
  const maxComm = Math.max(...months.map((m) => m.commission), 1);

  const award = (id: string) => {
    try {
      const top = actions.awardPool(id);
      toast.success(`Awarded to ${top.maker.name} at ${formatINR(top.quote.price)}`, { description: "Buyers are notified to check out. Nothing was charged before this point." });
    } catch (err) {
      toast.error((err as Error).message);
    }
  };
  useDemoCommand("admin:award", () => {
    const p = s.pools.find((x) => x.id === "vit-hoodie");
    if (p && !p.awardedQuoteId) award("vit-hoodie");
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <PageHeader
        eyebrow="Admin · Institution dashboard"
        title="Platform overview"
        body="Pool health, verification and the commission DemandFirst earns. Institutions such as VIT get this view for their own campus pools."
        actions={<Button variant="outline" onClick={() => { actions.reset(); toast.success("Demo reset"); }}><RotateCcw aria-hidden />Reset demo</Button>}
      />

      <dl data-tour="kpis" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Open pools" value={formatNum(open.length)} sub={`${formatNum(open.reduce((a, p) => a + p.buyers, 0))} buyers pooled`} />
        <Kpi label="Verified demand" value={`${(((ver.otp + ver.deposit) / verTotal) * 100).toFixed(1)}%`} sub={`${formatNum(ver.flagged)} flagged, held from bids`} />
        <Kpi label="GMV awarded (lifetime)" value={formatINR(e.gmvTotal)} sub={e.gmvLive ? `${formatINR(e.gmvLive)} this month` : "No award this month yet"} />
        <Kpi label="Commission earned" value={formatINR(e.commTotal)} sub={e.live.length ? e.live.map(({ p, q }) => `${p.units} × ${formatINR(q.price)} × 5% = ${formatINR(p.units * q.price * COMMISSION_RATE)}`).join(" · ") : "5% of each accepted quote"} accent />
      </dl>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card data-tour="admin-pools">
          <CardHeader><CardTitle>Pools</CardTitle><CardDescription>Close an auction to award the top-ranked quote. Buyers are charged only after this.</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-medium">Pool</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Status</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Units / target</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Verified</th>
                  <th scope="col" className="whitespace-nowrap py-2 pr-3 text-right font-medium">Best quote</th>
                  <th scope="col" className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {s.pools.map((p) => {
                  const best = bestQuote(s, p.id);
                  const won = awardedQuote(s, p);
                  const canAward = !p.awardedQuoteId && best && p.units >= p.targetQty;
                  return (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="py-3 pr-3"><Link to={`/pools/${p.id}`} className="font-medium hover:underline">{p.title}</Link></td>
                      <td className="py-3 pr-3"><StatusBadge status={p.status} /></td>
                      <td className="whitespace-nowrap py-3 pr-3 text-right tabular">{formatNum(p.units)} / {formatNum(p.targetQty)}</td>
                      <td className={cn("py-3 pr-3 text-right tabular", verifiedShare(p) < 0.9 && "text-warning")}>{(verifiedShare(p) * 100).toFixed(0)}%</td>
                      <td className="py-3 pr-3 text-right tabular">{won ? formatINR(won.price) : best ? formatINR(best.quote.price) : "—"}</td>
                      <td className="py-3 text-right">
                        {p.awardedQuoteId ? (
                          <span className="text-xs text-muted-foreground">{p.status === "delivered" ? "Delivered" : `${formatNum(p.paidUnits)} units paid`}</span>
                        ) : (
                          <Button size="sm" variant={canAward ? "default" : "outline"} disabled={!canAward} onClick={() => award(p.id)} title={canAward ? undefined : !best ? "No quotes yet" : "Target not reached"}>
                            <Gavel aria-hidden />Close & award
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Commission by month</CardTitle><CardDescription>Jul–Nov is simulated pilot history; December is live from this demo.</CardDescription></CardHeader>
          <CardContent>
            <ol className="flex h-44 items-end gap-3" aria-label="Commission by month">
              {months.map((m) => (
                <li key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] tabular text-muted-foreground">{m.commission ? `₹${(m.commission / 1000).toFixed(1)}k` : "₹0"}</span>
                  <div className={cn("w-full rounded-t-md transition-all duration-700", m.month === "Dec" ? "bg-primary" : "bg-primary/35")} style={{ height: `${Math.max(2, (m.commission / maxComm) * 100)}%` }} />
                  <span className="text-xs text-muted-foreground">{m.month}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-muted-foreground">Collected so far from checkouts in this demo: <span className="font-medium text-foreground tabular">{formatINR(e.collected)}</span></p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ShieldAlert className="size-4 text-primary" aria-hidden />Verification</CardTitle><CardDescription>Open pools only</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {[
              { k: "Phone OTP", v: ver.otp, icon: BadgeCheck, c: "bg-success" },
              { k: "₹49 refundable commitment", v: ver.deposit, icon: Wallet, c: "bg-primary" },
              { k: "Unverified (not counted)", v: ver.unverified, icon: AlertTriangle, c: "bg-warning" },
              { k: "Flagged as likely fake", v: ver.flagged, icon: ShieldAlert, c: "bg-destructive" },
            ].map((r) => (
              <div key={r.k}>
                <div className="flex justify-between text-sm"><span className="inline-flex items-center gap-1.5"><r.icon className="size-3.5 text-muted-foreground" aria-hidden />{r.k}</span><span className="tabular">{formatNum(r.v)}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-muted"><div className={cn("h-full rounded-full", r.c)} style={{ width: `${(r.v / verTotal) * 100}%` }} /></div>
              </div>
            ))}
            <p className="pt-1 text-xs text-muted-foreground">Flags: repeated phone numbers, bursts of sign-ups from one device, budgets far below every quote. Flagged and unverified demand is excluded from what manufacturers see.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Demand by campus and city</CardTitle><CardDescription><Link to="/map" className="text-primary hover:underline">Open the map</Link></CardDescription></CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {cityRows.map(([name, n]) => (
                <li key={name} className="text-sm">
                  <div className="flex justify-between"><span>{name}</span><span className="tabular text-muted-foreground">{formatNum(n)}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary/70" style={{ width: `${(n / cityRows[0][1]) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
          <CardContent>
            <ol className="space-y-3">
              {s.activity.slice(0, 7).map((a) => (
                <li key={a.id} className="text-sm">
                  <p>{a.text}</p>
                  <p className="text-xs text-muted-foreground">{timeAgo(a.at)}</p>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      <ClusteringLab />
    </div>
  );
}

function Kpi({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <Card className={cn("p-4", accent && "border-primary/40 bg-accent-soft/40")}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("mt-1 font-display text-2xl font-bold tabular", accent && "text-primary")}>{value}</dd>
      <dd className="mt-1 text-xs text-muted-foreground">{sub}</dd>
    </Card>
  );
}

function ClusteringLab() {
  const s = useStore((x) => x);
  const [pref, setPref] = useState<ProviderPref>(getProviderPreference());
  const [threshold, setThreshold] = useState(0.42);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<LabResult | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const run = async (t = threshold) => {
    setBusy(true);
    setErr(null);
    try {
      setRes(await runClusteringLab(s, t));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const changePref = (p: ProviderPref) => {
    setPref(p);
    setProviderPreference(p);
    setRes(null);
  };
  const groups = res?.clusters.filter((c) => c.members.length > 1) ?? [];
  const singles = res?.clusters.filter((c) => c.members.length === 1) ?? [];

  return (
    <section aria-labelledby="lab" className="mt-10">
      <Card>
        <CardHeader className="gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <CardTitle id="lab" className="flex items-center gap-2"><Brain className="size-5 text-primary" aria-hidden />AI clustering lab</CardTitle>
            <CardDescription className="mt-1 max-w-2xl">Re-clusters all {s.demands.length} raw demand texts from scratch, ignoring their current pools: embeddings, average-linkage on a hybrid score, then attribute extraction for each cluster.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Embedding provider" className="flex rounded-lg bg-muted p-1 text-xs">
              {(["auto", "offline"] as const).map((p) => (
                <button key={p} aria-pressed={pref === p} onClick={() => changePref(p)} className={cn("rounded-md px-2.5 py-1 font-medium text-muted-foreground cursor-pointer", pref === p && "bg-card text-foreground shadow-sm")}>
                  {p === "auto" ? "Real model" : "Offline fallback"}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Threshold
              <input type="range" min={0.25} max={0.7} step={0.01} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} onPointerUp={() => res && run()} onKeyUp={() => res && run()} className="w-28 accent-[var(--primary)]" aria-valuetext={threshold.toFixed(2)} />
              <span className="w-8 tabular text-foreground">{threshold.toFixed(2)}</span>
            </label>
            <Button onClick={() => run()} disabled={busy}>{busy ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}{res ? "Re-run" : "Run clustering"}</Button>
          </div>
        </CardHeader>
        <CardContent>
          {err && <p role="alert" className="mb-3 text-sm text-destructive">{err}</p>}
          {busy && !res && <p className="text-sm text-muted-foreground" aria-live="polite">Embedding {s.demands.length} demands{pref === "auto" ? " (the first run downloads all-MiniLM-L6-v2, about 23 MB)" : ""}…</p>}
          {!res && !busy && <EmptyState icon={Brain} title="Run the lab to see clusters form" body="Try lowering the threshold to watch unrelated demand merge, or raising it to watch pools split." />}
          {res && (
            <div aria-live="polite">
              <p className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="soft">{PROVIDER_LABEL[res.provider]}</Badge>
                <span className="tabular">{Math.round(res.ms)} ms · {groups.length} clusters · {singles.length} unclustered · threshold {res.threshold.toFixed(2)}</span>
                {res.note && <span className="text-warning">{res.note}</span>}
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                {groups.map((c, i) => (
                  <div key={i} className="rounded-lg border p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold capitalize">{c.product ?? "Mixed"} · {c.members.length} demands</h3>
                      <Badge variant="outline" className="tabular">cohesion {c.cohesion.toFixed(2)}</Badge>
                    </div>
                    {c.shared.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{c.shared.map((t) => <Badge key={t} variant="soft">{prettyToken(t)}</Badge>)}</div>}
                    <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                      {c.members.map((m) => <li key={m.id} className="truncate" title={m.text}>"{m.text}"</li>)}
                    </ul>
                  </div>
                ))}
              </div>
              {singles.length > 0 && (
                <div className="mt-4 rounded-lg border border-dashed p-4">
                  <h3 className="text-sm font-semibold">Emerging demand (not yet clustered)</h3>
                  <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                    {singles.map((c) => <li key={c.members[0].id} className="rounded-md bg-muted px-2 py-1">"{c.members[0].text}"</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
