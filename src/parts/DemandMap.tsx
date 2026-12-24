import { useEffect, useLayoutEffect, useRef, useState } from "react";
import mapPoints from "@/data/map-points.json";
import profiles from "@/ai/profiles.json";
import { onceSeen, still } from "@/lib/motion";
import { cn } from "@/lib/utils";

const XY = mapPoints.xy as [number, number][];
/** Rows are stored pool by pool, in the order of profiles.json, then the unpooled ones. */
const RANGES = (() => {
  let at = 0;
  return profiles.map((p) => ({ id: p.poolId, from: at, to: (at += p.size) }));
})();
export const poolOfRow = (i: number) => RANGES.find((r) => i >= r.from && i < r.to)?.id ?? null;

const LABELS: { id: string | null; text: string; x: number; y: number }[] = [
  { id: "vit-hoodie", text: "Hoodies", x: 118, y: 268 },
  { id: "campus-bottles", text: "Bottles", x: 835, y: 118 },
  { id: "bulk-notebooks", text: "Notebooks", x: 800, y: 968 },
  { id: "lab-keyboards", text: "Keyboards", x: 440, y: 445 },
  { id: null, text: "Lamps", x: 672, y: 458 },
  { id: null, text: "Lunchboxes", x: 502, y: 382 },
  { id: null, text: "Totes", x: 356, y: 690 },
];

let corpus: Promise<string[]> | null = null;
/** Corpus wording, loaded only when someone wants to read it. */
export const corpusTexts = () =>
  (corpus ??= import("@/data/corpus.json").then((m) =>
    (m.default.rows as unknown as [number, string][]).map((r) => r[1]),
  ));

/** Before they are read, the messages lie anywhere. The same anywhere each time. */
const anywhere = (n: number) => (Math.abs(Math.sin(n) * 43758.5453) % 1) * 1000;
const LOOSE = XY.map((_, i) => [anywhere(i * 12.9898 + 1), anywhere(i * 78.233 + 2)]);
const GATHER = 1400;

/** Where the tag can sit around the new dot, best first. */
const SIDES = [
  { up: false, left: false },
  { up: false, left: true },
  { up: true, left: false },
  { up: true, left: true },
];

export interface Landing {
  key: string;
  at: [number, number];
  /** the messages listed beside the map: each one gets a line */
  neighbours: number[];
  poolId: string | null;
}

/** Every demand in the corpus, placed by meaning. A new demand travels to its spot. */
export function DemandMap({ landing, className }: { landing?: Landing | null; className?: string }) {
  const box = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    tag = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState<{ i: number; text: string } | null>(null);
  const [arrived, setArrived] = useState(false);
  const [pos, setPos] = useState<[number, number]>([40, 40]);
  const [side, setSide] = useState(SIDES[0]);
  const lit = landing?.poolId ?? null;
  /** 0 to 1: how far the messages have moved from anywhere to the place their meaning gives them */
  const sorted = useRef(1);
  const redraw = useRef(() => {});
  useEffect(() => {
    if (still()) return;
    let frame = 0,
      from = 0;
    const step = (now: number) => {
      from ||= now;
      sorted.current = Math.min(1, (now - from) / GATHER);
      redraw.current();
      if (sorted.current < 1) frame = requestAnimationFrame(step);
    };
    sorted.current = 0;
    redraw.current();
    const stop = onceSeen(box.current!, () => {
      frame = requestAnimationFrame(step);
    });
    return () => {
      stop();
      cancelAnimationFrame(frame);
      sorted.current = 1;
    };
  }, []);

  // draw the dots; again when the size, theme or highlighted pool changes
  useEffect(() => {
    const el = box.current!,
      c = canvas.current!;
    const draw = () => {
      const w = el.clientWidth,
        h = el.clientHeight,
        dpr = Math.min(devicePixelRatio || 1, 2);
      if (!w) return;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const g = c.getContext("2d")!,
        css = getComputedStyle(document.documentElement),
        r = Math.max(1.7, w / 270);
      const t = sorted.current;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const dots = (colour: string, alpha: number, keep: (i: number) => boolean) => {
        g.fillStyle = css.getPropertyValue(colour);
        g.globalAlpha = alpha;
        g.beginPath();
        XY.forEach(([x, y], i) => {
          if (keep(i)) {
            // each sets off at its own moment and slows down on arrival
            const k = (1 - Math.min(1, Math.max(0, t * 1.45 - (i % 45) / 100))) ** 4,
              px = r + ((x + (LOOSE[i][0] - x) * k) / 1000) * (w - 2 * r),
              py = r + ((y + (LOOSE[i][1] - y) * k) / 1000) * (h - 2 * r);
            g.moveTo(px + r, py);
            g.arc(px, py, r, 0, 7);
          }
        });
        g.fill();
      };
      dots("--dot", 1, (i) => poolOfRow(i) !== lit || lit === null);
      if (lit) dots("--strong", 1, (i) => poolOfRow(i) === lit);
    };
    redraw.current = draw;
    draw();
    const size = new ResizeObserver(draw);
    size.observe(el);
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributeFilter: ["class"] });
    return () => {
      size.disconnect();
      theme.disconnect();
    };
  }, [lit]);

  useEffect(() => {
    if (!landing) return;
    setArrived(false);
    const go = requestAnimationFrame(() => requestAnimationFrame(() => setPos(landing.at)));
    const t = setTimeout(() => setArrived(true), still() ? 0 : 1250);
    return () => {
      cancelAnimationFrame(go);
      clearTimeout(t);
    };
  }, [landing?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // The first side where the tag stays on the map and covers no group name.
  useLayoutEffect(() => {
    if (!landing) return;
    const b = box.current!.getBoundingClientRect(),
      w = tag.current!.offsetWidth,
      h = tag.current!.offsetHeight,
      x = b.left + (landing.at[0] / 1000) * b.width,
      y = b.top + (landing.at[1] / 1000) * b.height;
    const names = [...box.current!.querySelectorAll("[data-name]")].map((n) => n.getBoundingClientRect());
    setSide(
      SIDES.find(({ up, left }) => {
        const l = left ? x + 12 - w : x - 10,
          t = up ? y - 16 - h : y + 16;
        return (
          l > b.left &&
          l + w < b.right &&
          t > b.top &&
          t + h < b.bottom &&
          names.every((n) => n.left > l + w + 4 || n.right < l - 4 || n.top > t + h + 2 || n.bottom < t - 2)
        );
      }) ?? SIDES[landing.at[0] > 620 ? 1 : 0],
    );
  }, [landing?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const look = async (e: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect(),
      x = ((e.clientX - b.left) / b.width) * 1000,
      y = ((e.clientY - b.top) / b.height) * 1000;
    let best = -1,
      d = 26 ** 2;
    XY.forEach((p, i) => {
      const q = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (q < d) {
        d = q;
        best = i;
      }
    });
    if (best < 0) {
      setHover(null);
      return;
    }
    if (best !== hover?.i) {
      const t = await corpusTexts();
      setHover({ i: best, text: t[best] });
    }
  };

  return (
    <figure className={className}>
      <div className="@container overflow-clip rounded-xl bg-[var(--stage)] p-3 sm:p-6">
        <div
          ref={box}
          onPointerMove={look}
          onPointerLeave={() => setHover(null)}
          className="relative aspect-[10/9] select-none"
          role="img"
          aria-label={`Map of ${XY.length.toLocaleString("en-IN")} demands placed by meaning. Hoodies, bottles and notebooks form three large separate groups, keyboards a small one.${landing ? ` Your demand lands ${lit ? `among the ${LABELS.find((l) => l.id === lit)?.text.toLowerCase()}` : "outside every pool"}.` : ""}`}
        >
          <canvas ref={canvas} className="absolute inset-0 size-full" />
          {landing && (
            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              aria-hidden
              className={cn(
                "absolute inset-0 size-full transition-opacity duration-500",
                arrived ? "opacity-100" : "opacity-0",
              )}
            >
              {landing.neighbours.map((i) => (
                <line
                  key={i}
                  x1={landing.at[0]}
                  y1={landing.at[1]}
                  x2={XY[i][0]}
                  y2={XY[i][1]}
                  stroke="var(--ink)"
                  strokeWidth={1.2}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
          )}
          {LABELS.map((l) => (
            <span
              key={l.text}
              data-name
              aria-hidden
              className={cn(
                "named absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-[var(--bubble)] px-2.5 py-1.5 text-sm leading-none @max-md:px-2 @max-md:text-xs",
                l.id ? "font-semibold" : "text-soft @max-md:hidden",
                l.id && l.id === lit && "bg-strong text-on-strong",
              )}
              style={{ left: `${l.x / 10}%`, top: `${l.y / 10}%` }}
            >
              {l.text}
            </span>
          ))}
          {landing && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 transition-transform duration-[1200ms] ease-[cubic-bezier(0.45,0,0.15,1)]"
              style={{ transform: `translate(${pos[0] / 10}%, ${pos[1] / 10}%)` }}
            >
              <span className="absolute -left-3.5 -top-3.5 size-7 rounded-full border-[4px] border-[#14203a] bg-accent shadow-lift" />
              <span
                ref={tag}
                className={cn(
                  "absolute whitespace-nowrap rounded-full bg-accent px-3 py-1.5 text-sm font-semibold leading-none text-on-accent",
                  side.up ? "bottom-full mb-5" : "top-5",
                  side.left ? "right-full -mr-3" : "-left-2.5",
                )}
              >
                Your demand
              </span>
            </div>
          )}
          {hover && (
            <div
              aria-hidden
              className="pointer-events-none absolute z-10 max-w-[16rem] rounded-lg rounded-tl-[0.25rem] bg-surface px-3 py-2 text-sm leading-snug shadow-lift"
              style={{ left: `${Math.min(XY[hover.i][0] / 10, 62)}%`, top: `calc(${XY[hover.i][1] / 10}% + 12px)` }}
            >
              {hover.text}
            </div>
          )}
        </div>
      </div>
      <figcaption className="mt-3 text-[0.9375rem] text-soft">
        Each dot is one synthetic demand, and a new one gets lines to its closest messages. The model describes every
        text with 384 numbers; this is a flat approximation (t-SNE), so trust the groups, not the exact distances.
        Matching uses all 384.
      </figcaption>
    </figure>
  );
}
