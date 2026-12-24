import evaluation from "@/data/evaluation.json";

export const METHODS = [
  { id: "keyword", name: "Keywords only", short: "Keywords" },
  { id: "embedding", name: "Meaning only", short: "Meaning" },
  { id: "hybrid", name: "Both, as we use them", short: "Both" },
] as const;

/** F1 on the held-out half, with 95% intervals. Attributes only, so it can be prerendered under a strict CSP. */
export function F1Chart({ className }: { className?: string }) {
  return (
    <figure className={className}>
      <figcaption className="mb-5 text-[0.9375rem] text-soft">
        <b className="font-semibold text-ink">F1 score.</b> 1 means every message in the right place. The bars show the
        95% range.
      </figcaption>
      <Plot W={640} className="w-full max-sm:hidden" />
      <Plot W={360} className="w-full sm:hidden" />
    </figure>
  );
}
function Plot({ W, className }: { W: number; className: string }) {
  const L = 8,
    R = W - 70,
    lo = 0.75,
    hi = 1,
    x = (v: number) => L + ((v - lo) / (hi - lo)) * (R - L),
    row = 62,
    ticks = W > 500 ? [0.75, 0.8, 0.85, 0.9, 0.95, 1] : [0.75, 0.85, 0.95];
  return (
    <svg
      viewBox={`0 0 ${W} ${row * 3 + 34}`}
      className={className}
      role="img"
      aria-label={`F1 score on ${evaluation.test} held-out demands. ${METHODS.map((m) => {
        const r = evaluation.methods[m.id].routing;
        return `${m.name}: ${r.f1.toFixed(2)}, 95% interval ${r.f1ci[0].toFixed(2)} to ${r.f1ci[1].toFixed(2)}`;
      }).join(". ")}.`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <path d={`M${x(t)} 6V${row * 3 + 8}`} stroke="var(--line)" />
          <text
            x={t === lo ? 0 : x(t)}
            y={row * 3 + 26}
            textAnchor={t === lo ? "start" : "middle"}
            fontSize={15}
            fill="var(--soft)"
            className="num"
          >
            {t.toFixed(2)}
          </text>
        </g>
      ))}
      {METHODS.map((m, i) => {
        const r = evaluation.methods[m.id].routing,
          y = row * i + 42,
          main = m.id === "hybrid",
          c = main ? "var(--strong)" : "var(--edge)";
        return (
          <g key={m.id} className={`i-${i}`}>
            <text
              x={L}
              y={y - 18}
              fontSize={17}
              fontWeight={main ? 600 : 400}
              fill="var(--ink)"
              stroke="var(--plot, var(--surface))"
              strokeWidth={7}
              strokeLinejoin="round"
              paintOrder="stroke"
            >
              {m.name}
            </text>
            <path
              className="band"
              d={`M${x(r.f1ci[0])} ${y}H${x(r.f1ci[1])}`}
              stroke={c}
              strokeWidth={8}
              strokeLinecap="round"
              opacity={main ? 0.3 : 0.35}
            />
            <circle
              className="mark"
              cx={x(r.f1)}
              cy={y}
              r={main ? 10 : 8}
              fill={main ? "var(--accent)" : c}
              stroke={main ? "var(--ink)" : "var(--plot, var(--surface))"}
              strokeWidth={main ? 3 : 2}
            />
            <text
              x={W}
              y={y + 7}
              textAnchor="end"
              fontSize={24}
              fontWeight={700}
              fill="var(--ink)"
              className="num read"
            >
              {r.f1.toFixed(2)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
