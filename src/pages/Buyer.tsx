import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AlertCircle, ArrowRight, BadgeCheck, Brain, CheckCircle2, Loader2, PackageOpen, PlusCircle, Receipt, ShieldCheck, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { CheckoutDialog, VerifyDialog } from "@/components/flows";
import { Countdown, EmptyState, PageHeader, PoolIcon, PoolProgress, StatusBadge } from "@/components/pool-bits";
import { actions, awardedQuote, store, useStore } from "@/data/store";
import { PLACE_NAMES } from "@/data/seed";
import { COMMISSION_RATE, type Demand } from "@/data/types";
import { useDemoCommand } from "@/demo/bus";
import { prettyToken } from "@/lib/clustering";
import { PROVIDER_LABEL } from "@/lib/embeddings";
import { findPoolsFor, type MatchResult } from "@/lib/match";
import { cn, formatINR } from "@/lib/utils";

const EXAMPLES = [
  { text: "Navy VIT hoodie with embroidered logo, size L, under ₹800", budget: 800, city: "VIT Vellore" },
  { text: "Steel water bottle that keeps drinks cold, with our campus logo", budget: 420, city: "VIT Chennai" },
  { text: "A4 long notebooks for the semester, recycled paper", budget: 250, city: "Chennai" },
  { text: "Foldable study lamp with USB charging for hostel rooms", budget: 900, city: "VIT Vellore" },
];

type Phase = { kind: "idle" } | { kind: "matching"; demand: Demand } | { kind: "done"; demand: Demand; result: MatchResult } | { kind: "error"; message: string };

export default function Buyer() {
  const navigate = useNavigate();
  const pools = useStore((s) => s.pools);
  const memberships = useStore((s) => s.memberships);
  const verifiedVia = useStore((s) => s.you.verifiedVia);
  const [text, setText] = useState("");
  const [budget, setBudget] = useState("");
  const [qty, setQty] = useState("1");
  const [city, setCity] = useState("VIT Vellore");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [verifyFor, setVerifyFor] = useState<null | (() => void)>(null);
  const [checkout, setCheckout] = useState<string | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const fill = (e: (typeof EXAMPLES)[number]) => {
    setText(e.text);
    setBudget(String(e.budget));
    setQty("1");
    setCity(e.city);
    setErrors({});
  };

  async function submit(override?: { text: string; budget: number; quantity: number; city: string }) {
    const input = override ?? { text: text.trim(), budget: Number(budget), quantity: Number(qty), city };
    const errs: Record<string, string> = {};
    if (input.text.length < 8) errs.text = "Describe the product in at least a few words.";
    if (!Number.isFinite(input.budget) || input.budget < 10) errs.budget = "Enter the most you would pay per unit, at least ₹10.";
    if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 20) errs.qty = "Between 1 and 20 units.";
    setErrors(errs);
    if (Object.keys(errs).length) return null;
    const demand = actions.postDemand(input);
    setPhase({ kind: "matching", demand });
    try {
      const result = await findPoolsFor(demand, store.get());
      const next: Phase = { kind: "done", demand, result };
      setPhase(next);
      return next;
    } catch (e) {
      setPhase({ kind: "error", message: (e as Error).message || "Matching failed." });
      return null;
    }
  }

  function withVerification(fn: () => void) {
    if (store.get().you.verifiedVia) fn();
    else setVerifyFor(() => fn);
  }

  function join(poolId: string, demandId: string) {
    try {
      actions.joinPool(poolId, demandId);
      const p = store.get().pools.find((x) => x.id === poolId)!;
      toast.success(`You joined "${p.title}"`, { description: `${p.units} of ${p.targetQty} units pledged. You pay nothing until a quote is accepted.` });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  function startPool(demandId: string) {
    try {
      const p = actions.createPool(demandId);
      toast.success("New pool started", { description: "Share it so others can join. Manufacturers see it once verified buyers pile in." });
      navigate(`/pools/${p.id}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  // ---- guided demo hooks ----
  useDemoCommand("buyer:prefill", () => fill(EXAMPLES[0]));
  useDemoCommand("buyer:match", () => {
    fill(EXAMPLES[0]);
    void submit({ ...EXAMPLES[0], quantity: 1 });
  });
  useDemoCommand("buyer:join", async () => {
    let ph = phaseRef.current;
    if (ph.kind !== "done") {
      const r = await submit({ ...EXAMPLES[0], quantity: 1 });
      if (!r) return;
      ph = r;
    }
    if (ph.kind !== "done" || !ph.result.match) return;
    if (store.get().memberships.some((m) => m.poolId === ph.result.match!.poolId)) return;
    if (!store.get().you.verifiedVia) {
      const code = actions.sendOtp("9876543210");
      actions.verifyOtp(code);
      toast("Demo SMS", { description: `Code ${code} sent to +91 98765 43210 and verified.` });
    }
    join(ph.result.match.poolId, ph.demand.id);
  });
  useDemoCommand("buyer:pay", () => {
    setCheckout("vit-hoodie");
    setTimeout(() => {
      try {
        if (!store.get().memberships.find((m) => m.poolId === "vit-hoodie")?.paid) {
          const p = actions.pay("vit-hoodie");
          toast.success("Payment confirmed", { description: `Receipt ${p.ref}` });
        }
        // close the modal so the tour panel is clickable again
        setTimeout(() => setCheckout(null), 2600);
      } catch (e) {
        toast.error((e as Error).message);
      }
    }, 1800);
  });

  const myPools = memberships.map((m) => ({ m, pool: pools.find((p) => p.id === m.poolId)! })).filter((x) => x.pool);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <PageHeader
        eyebrow="Buyer"
        title="Post a demand, join a pool"
        body="Say what you want in your own words. We find the pool of people who want the same thing, or start one."
        actions={verifiedVia ? <Badge variant="success"><BadgeCheck aria-hidden />Verified by {verifiedVia === "otp" ? "phone OTP" : "₹49 commitment"}</Badge> : <Button variant="outline" size="sm" onClick={() => setVerifyFor(() => () => {})}><ShieldCheck aria-hidden />Verify now</Button>}
      />

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-6">
          <Card data-tour="demand-form">
            <CardHeader>
              <CardTitle>What do you want made?</CardTitle>
              <CardDescription>Try an example:</CardDescription>
              <div className="flex flex-wrap gap-2 pt-1">
                {EXAMPLES.map((e) => (
                  <button key={e.text} type="button" onClick={() => fill(e)} className="rounded-full border px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-foreground cursor-pointer">
                    {e.text.split(",")[0].slice(0, 34)}{e.text.split(",")[0].length > 34 ? "…" : ""}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
                <div className="space-y-1.5">
                  <Label htmlFor="what">Describe it</Label>
                  <Textarea id="what" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Navy hoodie with our college logo embroidered, size L, warm fleece" aria-invalid={!!errors.text} aria-describedby={errors.text ? "what-err" : "what-hint"} maxLength={280} />
                  {errors.text ? <p id="what-err" className="text-xs text-destructive">{errors.text}</p> : <p id="what-hint" className="text-xs text-muted-foreground">Mention size, colour, material and customisation if they matter.</p>}
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="budget">Max price / unit (₹)</Label>
                    <Input id="budget" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, ""))} placeholder="800" aria-invalid={!!errors.budget} aria-describedby={errors.budget ? "budget-err" : undefined} />
                    {errors.budget && <p id="budget-err" className="text-xs text-destructive">{errors.budget}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="qty">Quantity</Label>
                    <Input id="qty" type="number" min={1} max={20} value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={!!errors.qty} aria-describedby={errors.qty ? "qty-err" : undefined} />
                    {errors.qty && <p id="qty-err" className="text-xs text-destructive">{errors.qty}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="city">Campus or city</Label>
                    <Select id="city" value={city} onChange={(e) => setCity(e.target.value)}>
                      {PLACE_NAMES.map((p) => <option key={p}>{p}</option>)}
                    </Select>
                  </div>
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={phase.kind === "matching"}>
                  {phase.kind === "matching" ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
                  {phase.kind === "matching" ? "Finding your pool…" : "Find my pool"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div data-tour="match-result" aria-live="polite">
            {phase.kind === "matching" && <MatchingSkeleton />}
            {phase.kind === "error" && (
              <Card className="border-destructive/40 p-5" role="alert">
                <div className="flex items-center gap-2 font-medium text-destructive"><AlertCircle className="size-4" aria-hidden />Matching failed</div>
                <p className="mt-1 text-sm text-muted-foreground">{phase.message} Your demand was saved; try again.</p>
                <Button className="mt-3" variant="outline" size="sm" onClick={() => void submit()}>Retry</Button>
              </Card>
            )}
            {phase.kind === "done" && (
              <MatchCard
                phase={phase}
                joined={memberships.some((m) => phase.result.match && m.poolId === phase.result.match.poolId)}
                onJoin={(poolId) => withVerification(() => join(poolId, phase.demand.id))}
                onStart={() => withVerification(() => startPool(phase.demand.id))}
              />
            )}
          </div>
        </div>

        <aside data-tour="my-pools" aria-labelledby="my-pools-h">
          <h2 id="my-pools-h" className="mb-3 text-lg font-semibold">My pools</h2>
          {myPools.length === 0 ? (
            <EmptyState icon={PackageOpen} title="You haven't joined a pool yet" body="Post a demand and join the pool it matches. Progress, bids and checkout show up here." />
          ) : (
            <ul className="space-y-4">
              {myPools.map(({ m, pool }) => {
                const q = awardedQuote(store.get(), pool);
                const total = q ? q.price * m.units * (1 + COMMISSION_RATE) : null;
                return (
                  <li key={pool.id}>
                    <Card className="p-4">
                      <div className="flex items-start gap-3">
                        <PoolIcon icon={pool.icon} className="size-9" />
                        <div className="min-w-0 flex-1">
                          <Link to={`/pools/${pool.id}`} className="font-medium hover:underline">{pool.title}</Link>
                          <p className="text-xs text-muted-foreground">{m.units} unit{m.units > 1 ? "s" : ""} · verified by {m.verifiedVia === "otp" ? "OTP" : "deposit"}</p>
                        </div>
                        <StatusBadge status={pool.status} />
                      </div>
                      <div className="mt-3"><PoolProgress pool={pool} compact /></div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        {pool.status === "awarded" ? <span>Accepted at {formatINR(q!.price)}</span> : <Countdown deadline={pool.deadline} />}
                        {m.paid ? (
                          <Button size="sm" variant="outline" onClick={() => setCheckout(pool.id)}><Receipt aria-hidden />Receipt {m.paid.ref}</Button>
                        ) : q ? (
                          <Button size="sm" onClick={() => setCheckout(pool.id)}>Pay {formatINR(total!)}</Button>
                        ) : (
                          <span>Pay nothing until a quote is accepted</span>
                        )}
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      <VerifyDialog
        open={verifyFor !== null}
        onOpenChange={(o) => !o && setVerifyFor(null)}
        onVerified={() => {
          const fn = verifyFor;
          setVerifyFor(null);
          fn?.();
        }}
      />
      {checkout && <CheckoutDialog poolId={checkout} open onOpenChange={(o) => !o && setCheckout(null)} />}
    </div>
  );
}

function MatchingSkeleton() {
  return (
    <Card className="p-5" aria-busy="true">
      <div className="flex items-center gap-2 text-sm font-medium"><Loader2 className="size-4 animate-spin text-primary" aria-hidden />Clustering your demand</div>
      <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
        <li className="flex items-center gap-2"><Brain className="size-4" aria-hidden />Embedding text (first run downloads a small model, up to 20 s)</li>
        <li className="flex items-center gap-2"><Wand2 className="size-4" aria-hidden />Extracting product, size, colour, material, price ceiling</li>
        <li className="flex items-center gap-2"><Sparkles className="size-4" aria-hidden />Scoring cosine similarity against every open pool</li>
      </ol>
    </Card>
  );
}

function MatchCard({ phase, joined, onJoin, onStart }: { phase: Extract<Phase, { kind: "done" }>; joined: boolean; onJoin: (poolId: string) => void; onStart: () => void }) {
  const pools = useStore((s) => s.pools);
  const { demand, result } = phase;
  const m = result.match;
  const pool = m ? pools.find((p) => p.id === m.poolId) : null;
  const a = demand.attrs;
  const chips = [
    a.product && `product: ${a.product}`,
    ...a.sizes.map((s) => `size: ${s}`),
    ...a.colours.map((c) => `colour: ${c}`),
    ...a.materials.map((x) => `material: ${x}`),
    ...a.customisation,
    a.priceCeiling && `ceiling: ${formatINR(a.priceCeiling)}`,
    a.campus && `campus: ${a.campus}`,
  ].filter(Boolean) as string[];

  return (
    <Card className="animate-fade-up overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-5 py-3 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium"><Brain className="size-3.5 text-primary" aria-hidden />{PROVIDER_LABEL[result.provider]}</span>
        <span className="text-muted-foreground tabular">{Math.round(result.ms)} ms</span>
      </div>
      <div className="space-y-5 p-5">
        {result.note && <p className="rounded-md bg-warning/10 px-3 py-2 text-xs text-warning">{result.note} Using the next provider.</p>}
        <div>
          <p className="text-xs font-medium text-muted-foreground">Extracted attributes</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{chips.length ? chips.map((c) => <Badge key={c} variant="outline">{c}</Badge>) : <span className="text-sm text-muted-foreground">None detected. Matching relies on the embedding alone.</span>}</div>
        </div>

        {m && pool ? (
          <>
            <div className="rounded-lg border p-4">
              <div className="flex items-start gap-3">
                <PoolIcon icon={pool.icon} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-success">Matched pool</p>
                  <h3 className="font-semibold">{pool.title}</h3>
                </div>
                <div className="text-right">
                  <div className="font-display text-2xl font-bold tabular text-primary">{(m.score * 100).toFixed(0)}</div>
                  <div className="text-[11px] text-muted-foreground">match score</div>
                </div>
              </div>
              <Progress className="mt-3 h-1.5" value={m.score} max={1} label="Match score" />
              <div className="mt-3"><PoolProgress pool={pool} compact /></div>
            </div>

            <div>
              <h4 className="text-sm font-semibold">Why you were grouped</h4>
              <ul className="mt-2 space-y-1.5 text-sm">
                {m.reasons.map((r) => <li key={r} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /><span>{r}</span></li>)}
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-semibold">Most similar demands already in the pool</h4>
              <ul className="mt-2 space-y-2">
                {m.topMembers.map((t) => (
                  <li key={t.id} className="flex items-start justify-between gap-3 rounded-lg border p-2.5 text-sm">
                    <span className="text-muted-foreground">"{t.text}"</span>
                    <Badge variant="soft" className="tabular">{t.sim.toFixed(2)}</Badge>
                  </li>
                ))}
              </ul>
              {m.shared.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Pool-wide shared attributes: {m.shared.map(prettyToken).join(" · ")}</p>}
            </div>

            {joined ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-success/10 p-3 text-sm text-success">
                <span className="inline-flex items-center gap-2"><CheckCircle2 className="size-4" aria-hidden />You're in. Track it under My pools.</span>
                <Button asChild size="sm" variant="outline"><Link to={`/pools/${pool.id}`}>Open pool<ArrowRight aria-hidden /></Link></Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button size="lg" className="flex-1" onClick={() => onJoin(pool.id)} disabled={pool.status === "awarded"}>Join this pool</Button>
                <Button size="lg" variant="outline" onClick={onStart}><PlusCircle aria-hidden />Start my own instead</Button>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-lg border border-dashed p-4">
            <h3 className="font-semibold">No existing pool is close enough</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Best candidate scored {result.candidates[0] ? (result.candidates[0].score * 100).toFixed(0) : 0} against a threshold of {(result.threshold * 100).toFixed(0)}. Start a pool and others who want the same thing will be clustered into it.
            </p>
            <Button className="mt-3" onClick={onStart}><PlusCircle aria-hidden />Start a new pool</Button>
          </div>
        )}

        {result.candidates.length > 1 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">All pool scores</summary>
            <ul className="mt-2 space-y-1">
              {result.candidates.map((c) => {
                const p = pools.find((x) => x.id === c.poolId);
                return (
                  <li key={c.poolId} className="flex items-center gap-3">
                    <span className="w-52 truncate">{p?.title}</span>
                    <div className="h-1.5 flex-1 rounded-full bg-muted"><div className={cn("h-full rounded-full", c.score >= result.threshold ? "bg-primary" : "bg-muted-foreground/40")} style={{ width: `${Math.max(0, c.score) * 100}%` }} /></div>
                    <span className="w-10 text-right tabular text-xs">{(c.score * 100).toFixed(0)}</span>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </div>
    </Card>
  );
}
