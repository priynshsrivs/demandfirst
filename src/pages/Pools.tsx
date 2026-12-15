import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader, PoolCard } from "@/components/pool-bits";
import { useStore } from "@/data/store";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "open", label: "Open" },
  { id: "bidding", label: "Bidding" },
  { id: "closed", label: "Closed" },
  { id: "all", label: "All" },
] as const;

export default function Pools() {
  const pools = useStore((s) => s.pools);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("open");
  const [cat, setCat] = useState("All");
  const cats = ["All", ...new Set(pools.map((p) => p.category))];

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return pools.filter((p) => {
      if (filter === "open" && (p.status === "awarded" || p.status === "delivered")) return false;
      if (filter === "bidding" && p.status !== "bidding") return false;
      if (filter === "closed" && !(p.status === "awarded" || p.status === "delivered")) return false;
      if (cat !== "All" && p.category !== cat) return false;
      return !term || `${p.title} ${p.summary} ${p.product} ${p.locations.map((l) => l.name).join(" ")}`.toLowerCase().includes(term);
    });
  }, [pools, q, filter, cat]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <PageHeader eyebrow="Marketplace" title="Demand pools" body="Every pool is a cluster of verified buyers who want the same thing. Join one, or post a demand and let AI place you." actions={<Button asChild><Link to="/buyer"><Plus aria-hidden />Post a demand</Link></Button>} />

      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative md:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hoodies, bottles, Chennai…" className="pl-9" aria-label="Search pools" type="search" />
        </div>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="Status" className="flex rounded-lg bg-muted p-1">
            {FILTERS.map((f) => (
              <button key={f.id} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className={cn("rounded-md px-3 py-1 text-sm font-medium text-muted-foreground cursor-pointer", filter === f.id && "bg-card text-foreground shadow-sm")}>{f.label}</button>
            ))}
          </div>
          <div role="group" aria-label="Category" className="flex flex-wrap gap-1">
            {cats.map((c) => (
              <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={cn("rounded-full border px-3 py-1 text-xs cursor-pointer", cat === c ? "border-primary bg-accent-soft text-accent-soft-foreground" : "text-muted-foreground hover:text-foreground")}>{c}</button>
            ))}
          </div>
        </div>
      </div>

      {shown.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map((p) => <PoolCard key={p.id} pool={p} />)}</div>
      ) : (
        <EmptyState icon={SearchX} title="No pools match" body="Nobody has pooled this yet. Post it as a demand and you'll start the first pool." action={<Button asChild><Link to="/buyer">Post a demand</Link></Button>} />
      )}
    </div>
  );
}
