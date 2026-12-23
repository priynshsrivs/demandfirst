import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Move } from "lucide-react";
import { cn } from "@/lib/utils";
import { COSTS, Garment } from "./art";

// Everything is in the artwork's own units (1000 × 1250), so nothing needs
// measuring on resize. The lens moves one way and its contents move back by the
// same amount: two transforms, no repaint of the images.
const W = 1000,
  H = 1250,
  LW = 440,
  LH = 470;
const START: [number, number] = [672, 596];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const partAt = (x: number, y: number) => {
  let best = "fleece",
    d = Infinity;
  for (const c of COSTS)
    for (const [px, py] of c.at) {
      const q = (px - x) ** 2 + ((py - y) * 0.9) ** 2;
      if (q < d) {
        d = q;
        best = c.id;
      }
    }
  return best;
};

export interface LensHandle {
  goTo(part: string): void;
}

export function XrayHoodie({
  onPart,
  handle,
  part,
}: {
  part: string;
  onPart: (id: string) => void;
  handle: React.RefObject<LensHandle | null>;
}) {
  const stage = useRef<HTMLDivElement>(null),
    lens = useRef<HTMLDivElement>(null),
    inner = useRef<HTMLSpanElement>(null);
  const s = useRef({
    x: START[0],
    y: START[1],
    tx: START[0],
    ty: START[1],
    raf: 0,
    part: "sewing",
    touched: false,
    drag: false,
  });
  const [said, say] = useState("");
  const line = COSTS.find((c) => c.id === part)!;

  const paint = useCallback(() => {
    const p = s.current,
      l = p.x - LW / 2,
      t = p.y - LH / 2;
    if (!lens.current || !inner.current) return; // the page can change between two frames
    lens.current.style.transform = `translate3d(${(l / LW) * 100}%, ${(t / LH) * 100}%, 0)`;
    inner.current.style.transform = `translate3d(${(-l / W) * 100}%, ${(-t / H) * 100}%, 0)`;
  }, []);
  const step = useCallback(() => {
    const p = s.current;
    p.x += (p.tx - p.x) * 0.22;
    p.y += (p.ty - p.y) * 0.22;
    const done = Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y) < 0.4;
    if (done) {
      p.x = p.tx;
      p.y = p.ty;
    }
    paint();
    p.raf = done ? 0 : requestAnimationFrame(step);
  }, [paint]);
  const aim = useCallback(
    (x: number, y: number, jump = false) => {
      const p = s.current;
      p.tx = clamp(x, LW * 0.36, W - LW * 0.36);
      p.ty = clamp(y, LH * 0.4, H - LH * 0.36);
      const next = partAt(p.tx, p.ty);
      if (next !== p.part) {
        p.part = next;
        onPart(next);
      }
      if (jump || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        p.x = p.tx;
        p.y = p.ty;
        paint();
      } else p.raf ||= requestAnimationFrame(step);
    },
    [onPart, paint, step],
  );

  useEffect(() => {
    handle.current = {
      goTo(id) {
        const c = COSTS.find((x) => x.id === id);
        if (!c?.at.length) return;
        s.current.touched = true;
        aim(...c.at[0]);
        s.current.part = id; // a point can sit near a neighbour's; keep the one asked for
        onPart(id);
      },
    };
    return () => {
      handle.current = null;
      cancelAnimationFrame(s.current.raf);
      s.current.raf = 0;
    };
  }, [aim, handle, onPart]);

  // One slow pass from hood to chest on arrival, so it is clear the lens moves.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0,
      t0 = 0;
    const from: [number, number] = [470, 270];
    const run = (t: number) => {
      const p = s.current;
      if (p.touched) return;
      t0 ||= t;
      const k = clamp((t - t0) / 1500, 0, 1),
        e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      p.x = p.tx = from[0] + (START[0] - from[0]) * e;
      p.y = p.ty = from[1] + (START[1] - from[1]) * e;
      paint();
      if (k < 1) raf = requestAnimationFrame(run);
    };
    const wait = setTimeout(() => {
      raf = requestAnimationFrame(run);
    }, 500);
    return () => {
      clearTimeout(wait);
      cancelAnimationFrame(raf);
    };
  }, [paint]);

  const at = (e: PointerEvent): [number, number] => {
    const b = stage.current!.getBoundingClientRect();
    return [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H];
  };
  // while dragging on touch, keep the view above the finger
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || s.current.drag) {
      s.current.touched = true;
      const [x, y] = at(e);
      aim(x, s.current.drag ? y - 120 : y);
    }
  };
  const onKey = (e: KeyboardEvent) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const p = s.current,
      k = e.shiftKey ? 150 : 55;
    p.touched = true;
    aim(p.tx + d[0] * k, p.ty + d[1] * k);
    const c = COSTS.find((x) => x.id === p.part)!;
    say(`${c.name}, ₹${c.cost} of ₹610. ${c.detail}.`);
  };

  return (
    <div
      ref={stage}
      onPointerMove={onMove}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse") {
          s.current.touched = true;
          aim(...at(e));
        }
      }}
      className="relative mx-auto aspect-[4/5] w-full select-none"
    >
      <Garment
        layer="hoodie"
        eager
        sizes="(min-width: 1280px) 520px, (min-width: 768px) 46vw, 92vw"
        alt="A navy pullover hoodie with VIT embroidered across the chest in off-white."
        className="absolute inset-0 size-full"
      />
      <svg
        viewBox={`0 0 ${W} ${H}`}
        aria-hidden
        className="absolute inset-0 size-full overflow-visible text-soft"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
      >
        <path d="M352 415H20M300 1048H20M34 415v242M34 806v242M27 425l7-10 7 10M27 1038l7 10 7-10" />
        <path d="M317 1125v84M683 1125v84M317 1196h118M565 1196h118M327 1189l-10 7 10 7M673 1189l10 7-10 7" />
      </svg>
      <span
        aria-hidden
        className="num absolute left-[3.4%] top-[58.5%] -translate-x-1/2 -translate-y-1/2 text-[0.9375rem] text-soft"
      >
        66 cm
      </span>
      <span
        aria-hidden
        className="num absolute left-1/2 top-[95.7%] -translate-x-1/2 -translate-y-1/2 text-[0.9375rem] text-soft"
      >
        58 cm
      </span>

      <div ref={lens} className="lens">
        <button
          type="button"
          aria-label="X-ray lens. Use the arrow keys to move it over the hoodie."
          aria-describedby="xray-what"
          onKeyDown={onKey}
          onPointerDown={(e) => {
            if (e.pointerType !== "mouse") {
              s.current.drag = true;
              s.current.touched = true;
              e.currentTarget.setPointerCapture(e.pointerId);
            }
          }}
          onPointerUp={() => {
            s.current.drag = false;
          }}
          onPointerCancel={() => {
            s.current.drag = false;
          }}
        >
          <span className="lens-glass">
            <span ref={inner} className="lens-in">
              <Garment
                layer="xray"
                eager
                sizes="(min-width: 1280px) 520px, (min-width: 768px) 46vw, 92vw"
                alt=""
                className="size-full"
              />
              <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="absolute inset-0 size-full" fill="none">
                {COSTS.flatMap((c) =>
                  c.at.map(([x, y]) => (
                    <g
                      key={`${x}-${y}`}
                      className={cn("transition-opacity", c.id === part ? "opacity-100" : "opacity-45")}
                    >
                      <circle cx={x} cy={y} r={15} stroke="var(--plate-hot)" strokeWidth={2.5} />
                      <circle cx={x} cy={y} r={4.5} fill="var(--plate-hot)" />
                    </g>
                  )),
                )}
              </svg>
            </span>
          </span>
          <span className="absolute -top-px left-0 flex -translate-y-full items-center gap-1.5 bg-plate px-2 py-1.5 text-[0.8125rem] font-medium leading-none text-plate-ink">
            <Move className="size-3.5" aria-hidden />
            X-ray
          </span>
        </button>
        <span className="pointer-events-none absolute -bottom-px left-0 right-0 flex translate-y-full items-baseline justify-between gap-2 bg-plate px-2.5 py-1.5 text-left text-[0.8125rem] leading-tight text-plate-ink">
          <span className="max-sm:hidden">{line.name}</span>
          <span className="sm:hidden">{line.short}</span>
          <span className="num text-base">₹{line.cost}</span>
        </span>
      </div>
      <span role="status" className="sr-only">
        {said}
      </span>
    </div>
  );
}
