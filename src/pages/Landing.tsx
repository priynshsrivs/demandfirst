import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, Boxes, Check, Gavel, IndianRupee, MessageSquarePlus, Minus, Sparkles, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Countdown, Leaderboard, PoolIcon, PoolProgress, StatusBadge, TierLadder } from "@/components/pool-bits";
import { bestQuote, useStore } from "@/data/store";
import { useTour } from "@/demo/tour";
import { formatINR, formatNum } from "@/lib/utils";

const STEPS = [
  { icon: MessageSquarePlus, title: "Post what you want", body: "Describe it in your own words with a price ceiling and quantity. Verify once by OTP or a ₹49 refundable commitment." },
  { icon: Sparkles, title: "AI pools similar demand", body: "Text embeddings and cosine similarity group scattered requests into one order, with extracted size, colour, material and price ceiling." },
  { icon: Gavel, title: "Manufacturers bid down", body: "Verified factories compete in a reverse auction. You pay only when a quote is accepted, with a 5% fee shown upfront." },
];

type Cell = boolean | string;
const COMPARE: { feature: string; us: Cell; alibaba: Cell; indiamart: Cell; pdd: Cell; kick: Cell }[] = [
  { feature: "Who starts the deal", us: "Consumers", alibaba: "Business buyer", indiamart: "Business buyer", pdd: "Seller's listing", kick: "Creator" },
  { feature: "Pools many small buyers into one order", us: true, alibaba: false, indiamart: false, pdd: "Group of 2–5", kick: true },
  { feature: "AI clustering of free-text demand", us: true, alibaba: false, indiamart: false, pdd: false, kick: false },
  { feature: "Manufacturers compete on price", us: "Reverse auction", alibaba: "RFQ quotes", indiamart: "Lead calls", pdd: false, kick: false },
  { feature: "Works for a 400-unit campus order", us: true, alibaba: "MOQ-bound", indiamart: "Manual", pdd: false, kick: "Needs a creator" },
  { feature: "Pay only after a quote is accepted", us: true, alibaba: false, indiamart: false, pdd: false, kick: "Pledge upfront" },
  { feature: "Fake-demand filtering", us: "OTP / deposit", alibaba: "Trade assurance", indiamart: false, pdd: false, kick: false },
];

function CellView({ v }: { v: Cell }) {
  if (v === true) return <Check className="mx-auto size-4 text-success" aria-label="Yes" />;
  if (v === false) return <Minus className="mx-auto size-4 text-muted-foreground/60" aria-label="No" />;
  return <span className="text-xs">{v}</span>;
}

const REVENUE = [
  { name: "Transaction commission", price: "3–5%", body: "On every accepted quote, shown to the buyer at checkout. 5% on the hoodie pool." },
  { name: "Manufacturer Pro plan", price: "₹999–2,999 / mo", body: "Early access to verified pools, bid analytics, and priority placement in ties." },
  { name: "Institutional dashboard", price: "Annual licence", body: "Colleges, RWAs and companies run their own demand pools with verification and reports." },
  { name: "Analytics and referrals", price: "Per report · per shipment", body: "Demand-trend reports for brands and logistics referral fees on every delivered batch." },
];

export default function Landing() {
  const pool = useStore((s) => s.pools.find((p) => p.id === "vit-hoodie"));
  const best = useStore((s) => bestQuote(s, "vit-hoodie"));
  const { start } = useTour();
  const drop = pool && best ? Math.round((1 - best.quote.price / pool.maxPrice) * 100) : 24;
  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden border-b">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_0%,color-mix(in_oklch,var(--primary)_14%,transparent),transparent)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.1fr_1fr]">
          <div data-tour="hero" className="animate-fade-up">
            <Badge variant="soft" className="mb-5"><Sparkles aria-hidden />AI demand clustering · reverse commerce</Badge>
            <h1 className="text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">
              Don't manufacture and hope people buy.{" "}
              <span className="text-primary">Find buyers, then manufacture.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              DemandFirst turns hundreds of scattered "I want this" messages into one verified bulk order, then lets manufacturers bid to make it.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link to="/buyer">Post a demand<ArrowRight aria-hidden /></Link></Button>
              <Button asChild size="lg" variant="outline"><Link to="/maker">I'm a manufacturer</Link></Button>
              <Button size="lg" variant="ghost" onClick={start}>Watch the 3-minute demo</Button>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-6">
              <div><dt className="text-xs text-muted-foreground">Buyers in hero pool</dt><dd className="mt-1 text-2xl font-bold tabular">{formatNum(pool?.buyers ?? 500)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Best bid vs ceiling</dt><dd className="mt-1 text-2xl font-bold tabular text-success">−{drop}%</dd></div>
              <div><dt className="text-xs text-muted-foreground">Platform fee</dt><dd className="mt-1 text-2xl font-bold tabular">5%</dd></div>
            </dl>
          </div>

          {/* live hero pool */}
          {pool && (
            <Card className="animate-fade-up p-5 shadow-xl [animation-delay:120ms] sm:p-6">
              <div className="flex items-start gap-3">
                <PoolIcon icon={pool.icon} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-muted-foreground">Live demo pool</p>
                  <h2 className="text-lg font-semibold leading-tight">{pool.title}</h2>
                </div>
                <StatusBadge status={pool.status} />
              </div>
              <div className="mt-5"><PoolProgress pool={pool} /></div>
              <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden />{formatNum(pool.buyers)} buyers · ceiling {formatINR(pool.maxPrice)}</span>
                {pool.status === "delivered" || pool.status === "awarded" ? <span>Quote accepted</span> : <Countdown deadline={pool.deadline} />}
              </div>
              <div className="mt-5"><TierLadder pool={pool} /></div>
              <div className="mt-5 border-t pt-4">
                <Leaderboard poolId={pool.id} compact />
              </div>
              <Button asChild variant="secondary" className="mt-4 w-full"><Link to="/pools/vit-hoodie">Open the pool<ArrowRight aria-hidden /></Link></Button>
            </Card>
          )}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section aria-labelledby="how" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">How it works</p>
        <h2 id="how" className="mt-1 text-3xl font-bold">Three steps from wish to factory floor</h2>
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-xl border bg-card p-6">
              <span className="absolute right-5 top-4 font-display text-5xl font-bold text-muted/80 dark:text-muted" aria-hidden>{i + 1}</span>
              <div className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground"><s.icon className="size-5" aria-hidden /></div>
              <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* WHY GROUPED teaser */}
      <section className="border-y bg-muted/40">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Our novelty</p>
            <h2 className="mt-1 text-3xl font-bold">Reverse commerce exists. Clustering messy consumer demand doesn't.</h2>
            <p className="mt-4 text-muted-foreground">
              "navy VIT hoodie, L, under 800", "hoody with vit chennai logo" and "warm sweatshirt with hood and campus logo" are the same order. We embed each request, group by cosine similarity, extract structured attributes, and show buyers and manufacturers exactly why requests were grouped.
            </p>
            <ul className="mt-6 space-y-2 text-sm">
              {["Sentence embeddings (all-MiniLM-L6-v2) with an offline fallback", "Attribute extraction: product, size, colour, material, price ceiling", "Hybrid score: 70% semantics, 20% attributes, 10% product match", "Explainable: every match lists its reasons and score"].map((t) => (
                <li key={t} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{t}</li>
              ))}
            </ul>
          </div>
          <Card className="p-5">
            <p className="text-xs font-medium text-muted-foreground">Why these were grouped · illustrative scores</p>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                ["Need a navy hoodie with VIT logo embroidered, size L, under 800", "0.91"],
                ["hoody with vit chennai logo, budget 750, size S", "0.84"],
                ["Warm sweatshirt with hood and campus logo for Bhopal winters", "0.78"],
              ].map(([t, s]) => (
                <li key={t} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                  <span>"{t}"</span><Badge variant="soft" className="tabular">{s}</Badge>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {["product: hoodie", "campus logo", "embroidered", "navy", "≤ ₹800"].map((t) => <Badge key={t} variant="outline">{t}</Badge>)}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Sizes S–XXL and colour stay as variants inside one pool, so they never fragment the order.</p>
          </Card>
        </div>
      </section>

      {/* COMPETITORS */}
      <section aria-labelledby="compare" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Landscape</p>
        <h2 id="compare" className="mt-1 text-3xl font-bold">Where DemandFirst fits</h2>
        <div className="mt-8 overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <caption className="sr-only">Feature comparison with Alibaba RFQ, IndiaMART, Pinduoduo and Kickstarter</caption>
            <thead>
              <tr className="border-b bg-muted/50 text-xs">
                <th scope="col" className="p-3 text-left font-medium text-muted-foreground">Capability</th>
                <th scope="col" className="p-3 text-center font-semibold text-primary">DemandFirst</th>
                <th scope="col" className="p-3 text-center font-medium">Alibaba RFQ</th>
                <th scope="col" className="p-3 text-center font-medium">IndiaMART</th>
                <th scope="col" className="p-3 text-center font-medium">Pinduoduo</th>
                <th scope="col" className="p-3 text-center font-medium">Kickstarter</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map((r) => (
                <tr key={r.feature} className="border-b last:border-0">
                  <th scope="row" className="p-3 text-left font-medium">{r.feature}</th>
                  <td className="bg-accent-soft/40 p-3 text-center font-medium"><CellView v={r.us} /></td>
                  <td className="p-3 text-center"><CellView v={r.alibaba} /></td>
                  <td className="p-3 text-center"><CellView v={r.indiamart} /></td>
                  <td className="p-3 text-center"><CellView v={r.pdd} /></td>
                  <td className="p-3 text-center"><CellView v={r.kick} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* REVENUE */}
      <section aria-labelledby="revenue" className="border-t bg-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Revenue model</p>
          <h2 id="revenue" className="mt-1 text-3xl font-bold">We earn when a batch actually gets made</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {REVENUE.map((r) => (
              <Card key={r.name} className="p-5">
                <IndianRupee className="size-5 text-primary" aria-hidden />
                <h3 className="mt-3 font-semibold">{r.name}</h3>
                <p className="mt-1 font-display text-xl font-bold">{r.price}</p>
                <p className="mt-2 text-sm text-muted-foreground">{r.body}</p>
              </Card>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted-foreground">
            Hoodie pool: 500 × ₹610 = {formatINR(305000)} GMV → {formatINR(15250)} commission from a single campus order. <Link to="/pitch" className="font-medium text-primary underline-offset-4 hover:underline">See the full business case</Link>
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="relative overflow-hidden rounded-2xl bg-primary px-6 py-12 text-primary-foreground sm:px-12">
          <div className="grid items-center gap-8 md:grid-cols-[1fr_auto]">
            <div>
              <h2 className="text-3xl font-bold">Have 400 people who want the same thing?</h2>
              <p className="mt-2 max-w-xl opacity-90">Start a pool in under a minute. Manufacturers come to you.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" variant="outline" className="border-transparent bg-white text-[#3730a3] hover:bg-white/90"><Link to="/buyer"><Boxes aria-hidden />Start a pool</Link></Button>
              <Button asChild size="lg" variant="ghost" className="text-primary-foreground hover:bg-white/10"><Link to="/maker"><BadgeCheck aria-hidden />Bid as a manufacturer</Link></Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
