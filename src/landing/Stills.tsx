import marksData from "@/data/hoodie-marks.json";
import mapPoints from "@/data/map-points.json";
import storyData from "@/data/story.json";
import { allIn } from "@/data/pricing";
import { cn, formatINR } from "@/lib/utils";

// Still pictures for the scroll story, drawn from the same data as the moving one.
const XY = mapPoints.xy as [number, number][];
const STITCH = marksData.marks as [number, number, number][];
const LIMITS = storyData.limits;

function Wall() {
  return (
    <ul className="flex flex-wrap gap-2.5 rounded-xl bg-[var(--stage)] p-4 sm:p-6">
      {(storyData.texts as [number, string][])
        .filter((_, i) => i % 4 === 0)
        .map(([i, t]) => (
          <li
            key={i}
            className="rounded-lg rounded-bl-[0.25rem] bg-[var(--bubble)] px-3.5 py-2 text-[0.9375rem] leading-snug"
          >
            {t}
          </li>
        ))}
    </ul>
  );
}
function MapStill() {
  const dots = (a: number, b: number) =>
    XY.slice(a, b)
      .map(([x, y]) => `M${x} ${y}h.1`)
      .join("");
  return (
    <svg
      viewBox="-30 -10 1060 1040"
      className="w-full max-w-xl rounded-xl bg-[var(--stage)]"
      role="img"
      aria-label="1,735 messages placed by meaning. 517 hoodie messages form one group, separate from 446 bottles, 690 notebooks and 37 keyboards."
    >
      <g strokeLinecap="round" strokeWidth={9}>
        <path d={dots(517, XY.length)} stroke="var(--dot)" />
        <path d={dots(0, 517)} stroke="var(--strong)" />
      </g>
      {(
        [
          ["Hoodies 517", 190, 175],
          ["Bottles 446", 852, 128],
          ["Notebooks 690", 838, 975],
          ["Keyboards 37", 452, 432],
        ] as const
      ).map(([t, x, y], i) => (
        <g key={t} fontSize={28} fontWeight={600} textAnchor="middle">
          <rect
            x={x - t.length * 8.4 - 18}
            y={y - 26}
            width={t.length * 16.8 + 36}
            height={52}
            rx={26}
            fill={i ? "var(--bubble)" : "var(--accent)"}
          />
          <text x={x} y={y + 10} fill={i ? "var(--ink)" : "var(--on-accent)"}>
            {t}
          </text>
        </g>
      ))}
    </svg>
  );
}
function Stitches() {
  return (
    <svg
      viewBox="0 100 1000 1050"
      className="w-full max-w-[27rem] overflow-visible"
      role="img"
      aria-label="500 stitches, one per verified buyer, draw the outline of a hoodie."
    >
      <clipPath id="stitch-disc">
        <circle cx={500} cy={625} r={500} />
      </clipPath>
      {/* navy on the circle in either theme; around it, whatever stands out from the page */}
      <g strokeWidth={6} strokeLinecap="round">
        <g stroke="var(--strong)">
          <g id="stitch-marks">
            {STITCH.map(([x, y, a]) => (
              <path key={`${x}-${y}`} d="M-5 0H5" transform={`translate(${x} ${y}) rotate(${a})`} />
            ))}
          </g>
        </g>
        <circle cx={500} cy={625} r={500} fill="var(--accent)" />
        <g stroke="var(--on-accent)" clipPath="url(#stitch-disc)">
          <use href="#stitch-marks" />
        </g>
      </g>
      <g textAnchor="middle" fill="var(--on-accent)">
        <text x={505} y={735} fontSize={150} fontWeight={800} fontFamily="Geologica" letterSpacing={-6}>
          500
        </text>
        <text x={505} y={785} fontSize={34} fontWeight={600}>
          verified buyers
        </text>
      </g>
    </svg>
  );
}
function Book() {
  return (
    <div className="panel max-w-xl p-5 sm:p-7">
      <table className="sheet-table">
        <caption className="sr-only">Buyers still in at each price</caption>
        <thead>
          <tr>
            <th scope="col">Bid</th>
            <th scope="col" className="r max-xs:hidden">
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
            const stay = LIMITS.filter((l) => l >= allIn(b)).length;
            return (
              <tr key={b}>
                <td className="num text-lg">{formatINR(b)}</td>
                <td className="r num text-lg max-xs:hidden">{formatINR(allIn(b))}</td>
                <td className="r num text-lg">{stay}</td>
                <td className={cn("pl-6!", b === 610 && "font-semibold text-good")}>
                  {b === 610 ? "Accepted" : stay < 400 ? "Too few for a target of 400" : "Outbid"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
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
