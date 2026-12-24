import india from "@/data/india.json";
import { PLACES, type PlaceName } from "@/data/places";
import { formatNum } from "@/lib/utils";

// Mercator, fitted to the corners of the source map.
const my = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const TOP = my(37.084109),
  BOTTOM = my(6.753659);
const at = (lat: number, lng: number): [number, number] => [
  ((lng - 68.18401) / (97.418146 - 68.18401)) * india.width,
  ((TOP - my(lat)) / (TOP - BOTTOM)) * india.height,
];
/** Where each name sits next to its dot, so neighbours do not collide. */
const LABEL: Partial<Record<PlaceName, [dx: number, dy: number, anchor: "start" | "middle" | "end"]>> = {
  "VIT Vellore": [0, 48, "middle"],
  "VIT Chennai": [1, 20, "start"],
  Chennai: [1, -9, "start"],
  Bengaluru: [-1, -4, "end"],
  Hyderabad: [-1, 0, "end"],
  Pune: [-1, 0, "end"],
  Coimbatore: [-1, 10, "end"],
};

export function PlaceMap({ places, unit }: { places: Partial<Record<PlaceName, number>>; unit: string }) {
  const rows = (Object.entries(places) as [PlaceName, number][]).sort((a, b) => b[1] - a[1]),
    max = rows[0]?.[1] ?? 1;
  return (
    <figure>
      <svg
        viewBox="0 0 612 696"
        className="w-full"
        role="img"
        aria-label={`Map of India with verified ${unit} by place. ${rows.map(([n, v]) => `${n} ${v}`).join(", ")}.`}
      >
        <g fill="var(--land)" stroke="var(--surface)" strokeWidth={1.4} strokeLinejoin="round">
          {india.states.map((s) => (
            <path key={s.name} d={s.d} />
          ))}
        </g>
        {rows.map(([name, n], i) => {
          const [x, y] = at(PLACES[name].lat, PLACES[name].lng);
          return (
            <circle
              key={name}
              className="place"
              style={{ ["--i" as string]: i }}
              cx={x}
              cy={y}
              r={Math.max(3.5, 30 * Math.sqrt(n / max))}
              fill="var(--accent)"
              fillOpacity={0.8}
              stroke="var(--pin)"
              strokeWidth={2}
            />
          );
        })}
        {rows.map(([name, n]) => {
          const [x, y] = at(PLACES[name].lat, PLACES[name].lng),
            r = Math.max(3.5, 30 * Math.sqrt(n / max)),
            [dx, dy, a] = LABEL[name] ?? [1, 0, "start"];
          return (
            <text
              key={name}
              x={x + dx * (r + 6)}
              y={y + dy + 5}
              textAnchor={a}
              className="text-[1rem] max-sm:text-[1.4rem]"
              fill="var(--ink)"
              stroke="var(--surface)"
              strokeWidth={5}
              strokeLinejoin="round"
              paintOrder="stroke"
            >
              {name} <tspan className="num text-[1.1em]">{formatNum(n)}</tspan>
            </text>
          );
        })}
      </svg>
      <figcaption className="mt-3 text-[0.9375rem] text-soft">
        Circle area shows verified {unit}. Outline:{" "}
        <a className="link" href="https://mapsvg.com/maps/india">
          MapSVG
        </a>
        ,{" "}
        <a className="link" href="https://creativecommons.org/licenses/by/4.0/">
          CC BY 4.0
        </a>
        , simplified.
      </figcaption>
    </figure>
  );
}
