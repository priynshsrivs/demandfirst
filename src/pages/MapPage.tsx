import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CircleMarker, MapContainer, TileLayer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { PageHeader } from "@/components/pool-bits";
import { useStore } from "@/data/store";
import { formatNum } from "@/lib/utils";

export default function MapPage() {
  const pools = useStore((s) => s.pools.filter((p) => p.status !== "delivered"));
  const [poolId, setPoolId] = useState("all");

  const points = useMemo(() => {
    const m = new Map<string, { name: string; city: string; lat: number; lng: number; buyers: number; pools: { id: string; title: string; n: number }[] }>();
    for (const p of pools) {
      if (poolId !== "all" && p.id !== poolId) continue;
      for (const l of p.locations) {
        const cur = m.get(l.name) ?? { name: l.name, city: l.city, lat: l.lat, lng: l.lng, buyers: 0, pools: [] };
        cur.buyers += l.buyers;
        cur.pools.push({ id: p.id, title: p.title, n: l.buyers });
        m.set(l.name, cur);
      }
    }
    return [...m.values()].sort((a, b) => b.buyers - a.buyers);
  }, [pools, poolId]);
  const max = points[0]?.buyers ?? 1;
  const total = points.reduce((a, p) => a + p.buyers, 0);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <PageHeader eyebrow="Hyperlocal" title="Where demand is pooling" body="Circle size is the number of verified buyers at each campus or city. Manufacturers use it to plan shipping; we use it to decide where to launch next." />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="isolate overflow-hidden" data-tour="map">
          <div className="h-[460px] w-full sm:h-[560px]">
            <MapContainer center={[16.5, 78.5]} zoom={5} scrollWheelZoom={false} className="h-full w-full" attributionControl>
              <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              {points.map((p) => (
                <CircleMarker key={p.name} center={[p.lat, p.lng]} radius={8 + 28 * Math.sqrt(p.buyers / max)} pathOptions={{ color: "#4f46e5", fillColor: "#6366f1", fillOpacity: 0.35, weight: 2 }}>
                  <Tooltip direction="top">
                    <strong>{p.name}</strong> · {formatNum(p.buyers)} buyers
                    <br />
                    {p.pools.map((x) => `${x.title}: ${x.n}`).join(" · ")}
                  </Tooltip>
                </CircleMarker>
              ))}
            </MapContainer>
          </div>
        </Card>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="mp" className="text-sm font-medium">Pool</label>
            <Select id="mp" value={poolId} onChange={(e) => setPoolId(e.target.value)}>
              <option value="all">All open pools</option>
              {pools.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </Select>
          </div>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">{formatNum(total)} buyers across {points.length} locations</p>
            <ol className="mt-3 space-y-3">
              {points.map((p, i) => (
                <li key={p.name} className="text-sm">
                  <div className="flex justify-between gap-2"><span><span className="mr-2 tabular text-muted-foreground">{i + 1}</span>{p.name}</span><span className="font-medium tabular">{formatNum(p.buyers)}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary/70" style={{ width: `${(p.buyers / max) * 100}%` }} /></div>
                  <p className="mt-1 text-xs text-muted-foreground">{p.pools.map((x, j) => <span key={x.id}>{j > 0 && " · "}<Link to={`/pools/${x.id}`} className="hover:underline">{x.title.split(",")[0]}</Link></span>)}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
