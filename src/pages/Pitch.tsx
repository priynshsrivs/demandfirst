import { Link } from "react-router-dom";
import { ArrowRight, Building2, Clock, Factory, LineChart, Package, Sparkles, Truck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatINR } from "@/lib/utils";

const REVENUE = [
  { icon: Sparkles, name: "Transaction commission", price: "3–5% of GMV", body: "Charged on every accepted quote and shown to the buyer at checkout. 5% on consumer pools, 3% on large institutional orders.", primary: true },
  { icon: Factory, name: "Manufacturer plans", price: "₹999–2,999 / month", body: "Starter ₹999: 10 quotes a month. Pro ₹1,999: early pool access and bid analytics. Scale ₹2,999: API, multiple plants, priority in ties." },
  { icon: Building2, name: "Institutional dashboard", price: "₹50k–2L / year", body: "Colleges, hostels, RWAs and companies run their own verified pools with SSO, approvals and spend reports." },
  { icon: LineChart, name: "Analytics reports", price: "₹15k+ per report", body: "Anonymised demand trends by campus, category and price point for brands and manufacturers planning production." },
  { icon: Truck, name: "Logistics referrals", price: "₹8–15 per parcel", body: "Referral fees from shipping partners on every delivered batch, routed by the demand map." },
];

const ROADMAP = [
  { when: "Now", what: "Working MVP: AI clustering, verified pools, reverse auction, transparent checkout, institutional dashboard." },
  { when: "Month 1–2", what: "VIT pilot across 4 campuses with 10 Tiruppur and Erode apparel makers. Real OTP (MSG91) and UPI escrow (Razorpay Route)." },
  { when: "Month 3–6", what: "Supabase backend with realtime bids, manufacturer KYC (GST, Udyam), institutional dashboard sold to 5 colleges." },
  { when: "Month 6–12", what: "Expand to stationery, drinkware and electronics accessories; RWAs and corporate gifting; logistics partner APIs." },
  { when: "Year 2", what: "Demand-forecast reports for brands; ONDC integration so pools reach manufacturers already selling on the network." },
];

export default function Pitch() {
  const units = 500, price = 610, ceiling = 800;
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <header className="text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">The business</p>
        <h1 className="mt-2 text-3xl font-bold sm:text-5xl">Find buyers, then manufacture.</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">DemandFirst is reverse e-commerce with an AI layer that turns scattered consumer wishes into verified bulk orders manufacturers compete for.</p>
      </header>

      <Section n="01" title="The problem">
        <div className="grid gap-4 md:grid-cols-3">
          <Point icon={Users} title="Buyers are fragmented" body="500 students want a batch hoodie, but they're in 4 campuses, 30 WhatsApp groups and nobody's spreadsheet. Each alone pays retail or goes without." />
          <Point icon={Factory} title="Factories guess demand" body="Small manufacturers produce speculatively, discount unsold stock and never see the 400-unit orders sitting in group chats." />
          <Point icon={Package} title="Existing tools don't fit" body="RFQ marketplaces assume one business buyer. Group-buying apps start from a seller's listing. Crowdfunding needs a creator and upfront money." />
        </div>
      </Section>

      <Section n="02" title="The solution">
        <div className="grid gap-4 md:grid-cols-3">
          <Point icon={Sparkles} title="Cluster" body="Each demand is embedded, matched by cosine similarity and attribute extraction, and merged into a pool with an explanation of why." />
          <Point icon={Users} title="Verify" body="OTP or a ₹49 refundable commitment filters fake demand, so manufacturers bid on buyers, not likes." />
          <Point icon={Factory} title="Auction" body="Verified manufacturers bid down. Ranking blends price, rating and delivery. Buyers pay only after a quote is accepted." />
        </div>
      </Section>

      <Section n="03" title="Why now">
        <ul className="grid gap-3 text-sm md:grid-cols-2">
          {[
            ["Sentence embeddings are cheap", "A 23 MB model clusters demand in the browser. Two years ago this needed a GPU server."],
            ["UPI makes commitments frictionless", "A ₹49 refundable hold is one tap, which makes verified demand practical at consumer scale."],
            ["MSMEs are going digital", "Apparel, stationery and steelware clusters in Tiruppur, Sivakasi and Rajkot already quote over WhatsApp and GST-registered marketplaces."],
            ["Custom over generic", "Campus, club and company merchandise is bought in batches, exactly the shape of demand that pooling serves."],
          ].map(([t, b]) => (
            <li key={t} className="rounded-xl border bg-card p-4"><p className="font-semibold">{t}</p><p className="mt-1 text-muted-foreground">{b}</p></li>
          ))}
        </ul>
      </Section>

      <Section n="04" title="Revenue model" id="revenue">
        <div data-tour="revenue" className="grid gap-4 sm:grid-cols-2">
          {REVENUE.map((r) => (
            <Card key={r.name} className={r.primary ? "border-primary/40 bg-accent-soft/40 p-5 sm:col-span-2" : "p-5"}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 font-semibold"><r.icon className="size-4 text-primary" aria-hidden />{r.name}</div>
                <span className="font-display text-lg font-bold text-primary">{r.price}</span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{r.body}</p>
            </Card>
          ))}
        </div>
        <Card className="mt-4 p-5">
          <h3 className="font-semibold">Unit economics: the VIT hoodie pool</h3>
          <dl className="mt-3 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div><dt className="text-muted-foreground">Buyers</dt><dd className="font-display text-xl font-bold tabular">{units}</dd></div>
            <div><dt className="text-muted-foreground">Winning quote</dt><dd className="font-display text-xl font-bold tabular">{formatINR(price)}</dd></div>
            <div><dt className="text-muted-foreground">GMV</dt><dd className="font-display text-xl font-bold tabular">{formatINR(units * price)}</dd></div>
            <div><dt className="text-muted-foreground">Our 5%</dt><dd className="font-display text-xl font-bold tabular text-primary">{formatINR(units * price * 0.05)}</dd></div>
          </dl>
          <p className="mt-3 text-sm text-muted-foreground">Each buyer pays {formatINR(price * 1.05)} including the fee, {formatINR(ceiling - price * 1.05)} below their {formatINR(ceiling)} ceiling. The manufacturer gets a pre-sold, verified 500-unit order with zero marketing spend.</p>
        </Card>
      </Section>

      <Section n="05" title="Market">
        <div className="grid gap-4 md:grid-cols-3">
          <Point icon={Users} title="Beachhead: campuses" body="India has over 4 crore higher-education students (AISHE). Merch, stationery and hostel essentials are bought in batches every semester." />
          <Point icon={Building2} title="Next: institutions" body="Hostels, RWAs, coaching centres and companies buying uniforms, gifting and supplies in repeat cycles." />
          <Point icon={LineChart} title="Bottom-up sizing" body="If 10% of students make 2 pooled purchases a year at ₹500, that's about ₹430 crore GMV and ₹21 crore commission at 5%. Our estimate, not a cited figure." />
        </div>
      </Section>

      <Section n="06" title="Roadmap">
        <ol className="relative space-y-4 border-l pl-6">
          {ROADMAP.map((r) => (
            <li key={r.when} className="relative">
              <span className="absolute -left-[31px] top-1 grid size-4 place-items-center rounded-full border-2 border-primary bg-background" aria-hidden />
              <p className="flex items-center gap-1.5 text-sm font-semibold text-primary"><Clock className="size-3.5" aria-hidden />{r.when}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{r.what}</p>
            </li>
          ))}
        </ol>
      </Section>

      <div className="mt-16 rounded-2xl border bg-card p-8 text-center">
        <h2 className="text-2xl font-bold">See it work</h2>
        <p className="mt-2 text-muted-foreground">Post a demand and watch it cluster, or run the guided 3-minute demo from the header.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button asChild><Link to="/buyer">Post a demand<ArrowRight aria-hidden /></Link></Button>
          <Button asChild variant="outline"><Link to="/pools/vit-hoodie">Open the hoodie pool</Link></Button>
        </div>
      </div>
    </div>
  );
}

function Section({ n, title, children, id }: { n: string; title: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} aria-labelledby={`s-${n}`} className="mt-16">
      <div className="mb-6 flex items-baseline gap-3">
        <span className="font-display text-sm font-bold text-primary tabular">{n}</span>
        <h2 id={`s-${n}`} className="text-2xl font-bold">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Point({ icon: I, title, body }: { icon: React.ComponentType<{ className?: string }>; title: string; body: string }) {
  return (
    <Card className="p-5">
      <I className="size-5 text-primary" aria-hidden />
      <h3 className="mt-3 font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </Card>
  );
}
