import marksData from "@/data/hoodie-marks.json";
import mapPoints from "@/data/map-points.json";
import storyData from "@/data/story.json";
import { allIn } from "@/data/pricing";
import { formatINR } from "@/lib/utils";

// Still pictures for the scroll story, drawn from the same data as the moving one.
const XY = mapPoints.xy as [number, number][];
const STITCH = marksData.marks as [number, number, number][];
const LIMITS = storyData.limits;
const LEVELS = [...new Set(LIMITS)]
  .sort((a, b) => b - a)
  .map((p) => ({ p, still: LIMITS.filter((l) => l >= p).length }));

function Wall() {
  return (
    <ul className="columns-1 gap-8 border-y border-line py-4 text-[0.9375rem] sm:columns-2">
      {(storyData.texts as [number, string][])
        .filter((_, i) => i % 3 === 0)
        .map(([i, t]) => (
          <li key={i} className="break-inside-avoid py-1 text-soft">
            {t}
          </li>
        ))}
    </ul>
  );
}
function MapStill() {
  const d = (a: number, b: number) =>
    XY.slice(a, b)
      .map(([x, y]) => `M${x - 4} ${y}h8`)
      .join("");
  return (
    <svg
      viewBox="-10 -10 1020 1020"
      className="w-full max-w-xl"
      role="img"
      aria-label="1,735 messages placed by meaning. 517 hoodie messages form one group, separate from 446 bottles, 690 notebooks and 37 keyboards."
    >
      <path d={d(517, XY.length)} stroke="var(--soft)" strokeWidth={4} opacity={0.6} />
      <path d={d(0, 517)} stroke="var(--accent)" strokeWidth={5} />
      <g fill="var(--ink)" fontSize={28}>
        <text x={120} y={185}>
          Hoodies 517
        </text>
        <text x={790} y={130}>
          Bottles 446
        </text>
        <text x={740} y={985}>
          Notebooks 690
        </text>
        <text x={385} y={440}>
          Keyboards 37
        </text>
      </g>
    </svg>
  );
}
function Stitches() {
  return (
    <svg
      viewBox="0 0 1000 1250"
      className="w-full max-w-[26rem]"
      role="img"
      aria-label="500 stitches, one per verified buyer, draw the outline of a hoodie."
    >
      {STITCH.map(([x, y, a]) => (
        <path
          key={`${x}-${y}`}
          d="M-6 0H6"
          transform={`translate(${x} ${y}) rotate(${a})`}
          stroke="var(--accent)"
          strokeWidth={4}
        />
      ))}
      <text x={505} y={745} textAnchor="middle" fontSize={150} fontWeight={800} fill="var(--accent)" fontFamily="Anek">
        500
      </text>
      <text x={505} y={790} textAnchor="middle" fontSize={30} fill="var(--ink)">
        verified buyers
      </text>
    </svg>
  );
}
function Book() {
  return (
    <table className="sheet-table max-w-xl">
      <caption className="sr-only">Buyers still in at each price</caption>
      <thead>
        <tr>
          <th scope="col">Bid</th>
          <th scope="col" className="r">
            Buyer pays
          </th>
          <th scope="col" className="r">
            Buyers who stay
          </th>
          <th scope="col" className="pl-6!">
            Result
          </th>
        </tr>
      </thead>
      <tbody>
        {[720, 650, 610].map((b) => {
          const stay = LEVELS.length ? LIMITS.filter((l) => l >= allIn(b)).length : 0;
          return (
            <tr key={b}>
              <td className="num text-xl">{formatINR(b)}</td>
              <td className="r num text-xl">{formatINR(allIn(b))}</td>
              <td className="r num text-xl">{stay}</td>
              <td className="pl-6">{b === 610 ? "Accepted" : stay < 400 ? "Too few for a target of 400" : "Outbid"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
export default function Stills({ name }: { name: string }) {
  switch (name) {
    case "wall":
      return <Wall />;
    case "map":
      return <MapStill />;
    case "stitch":
      return <Stitches />;
    case "book":
      return <Book />;
    default:
      return null;
  }
}
