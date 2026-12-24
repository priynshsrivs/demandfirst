// Who the counted buyers are, as totals: where they are, and what they asked for.
import { OFFERS } from "@/data/order-sheet";
import type { PlaceName } from "@/data/places";
import counts from "@/data/pool-counts.json";
import type { Pool } from "@/data/types";
import { cn, formatNum } from "@/lib/utils";

/** Counts as bars. What the order does not make is grey, and silence is fainter still. */
function Bars({
  rows,
  caption,
  title,
}: {
  rows: { name: string; n: number; kind?: "made" | "other" | "silent" }[];
  caption: string;
  title?: string;
}) {
  const max = Math.max(...rows.map((r) => r.n), 1);
  return (
    <table className="w-full max-w-2xl">
      <caption className={title ? "display-4 mb-2 text-left" : "sr-only"}>
        {title}
        <span className="sr-only">{title ? `. ${caption}` : caption}</span>
      </caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name}>
            <th scope="row" className="w-32 py-1.5 pr-4 text-left font-normal leading-tight">
              {r.name}
            </th>
            <td className="py-1.5">
              <span className="bar relative block h-5 bg-tint" aria-hidden>
                <i
                  className={cn(
                    "absolute inset-0 origin-left",
                    !r.kind || r.kind === "made" ? "bg-strong" : "bg-edge",
                    r.kind === "silent" && "opacity-45",
                  )}
                  style={{ transform: `scaleX(${r.n / max})` }}
                />
              </span>
            </td>
            <td className="num w-14 py-1.5 text-right text-lg">{formatNum(r.n)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PlaceBars({ places, unit }: { places: Partial<Record<PlaceName, number>>; unit: string }) {
  const rows = Object.entries(places)
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => ({ name, n }));
  return rows.length ? (
    <Bars rows={rows} caption={`Verified ${unit} by place`} />
  ) : (
    <p className="text-soft">No verified buyers yet.</p>
  );
}

const KIND: Record<string, string> = {
  size: "Size",
  colour: "Colour",
  volume: "Volume",
  pages: "Pages",
  paper: "Paper",
  layout: "Layout",
};
/** What the counted messages name, next to what the order makes. Only where they name more than one thing. */
export const askedFor = (poolId: string) =>
  (counts.find((c) => c.id === poolId)?.asks ?? [])
    .map((a) => {
      const offer = OFFERS[poolId].find((o) => o.kind === a.kind)!;
      const rows = (a.rows as [string, number][]).map(([name, n]) => ({
        name: name ? name.charAt(0).toUpperCase() + name.slice(1) : "Did not say",
        n,
        kind: !name
          ? ("silent" as const)
          : name.split(" or ").some((x) => offer.makes.includes(x))
            ? ("made" as const)
            : ("other" as const),
      }));
      return {
        title: KIND[a.kind],
        says: offer.says,
        rows,
        others: rows.filter((r) => r.kind === "other").reduce((sum, r) => sum + r.n, 0),
      };
    })
    .filter((a) => a.rows.filter((r) => r.kind !== "silent").length > 1);

export function AskedFor({ pool }: { pool: Pool }) {
  return (
    <div className="grid gap-x-14 gap-y-8 md:grid-cols-2">
      {askedFor(pool.id).map((a) => (
        <div key={a.title}>
          <Bars rows={a.rows} title={a.title} caption={`Buyers by what they named, out of the ${pool.units} counted`} />
          {a.others > 0 && (
            <p className="mt-3 max-w-[48ch] text-soft">
              <span className="num text-lg font-bold text-ink">{formatNum(a.others)}</span> named something else. This
              order is {a.says}, and we say so before anyone joins.
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
