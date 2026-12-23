import type { ReactNode } from "react";
import type { PoolIcon } from "@/data/catalog";
import { cn } from "@/lib/utils";

// "Flats": the plain line drawings a factory works from. Solid lines are edges
// and seams, dashed lines are stitching. Drawn for this project.
const S = { strokeDasharray: "2.6 1.9", strokeWidth: 0.9 };

/** 65% layout in key units: five rows, sixteen units wide, 68 keys. */
const KEY_ROWS = [
  [...Array<number>(13).fill(1), 2, 1],
  [1.5, ...Array<number>(12).fill(1), 1.5, 1],
  [1.75, ...Array<number>(11).fill(1), 2.25, 1],
  [2.25, ...Array<number>(10).fill(1), 1.75, 1, 1],
  [1.25, 1.25, 1.25, 6.25, 1, 1, 1, 1, 1, 1],
];

const DRAWINGS: Record<PoolIcon, ReactNode> = {
  hoodie: (
    <>
      <path d="M46 34 33 40 17 89l11 4 9-27v33h46V66l9 27 11-4-16-49-13-6" />
      <path d="M46 34C42 16 50 8 60 8s18 8 14 26q-14 10-28 0Z" />
      <path d="M51 34c-3-14 2-19 9-19s12 5 9 19l-9 7Z" />
      <path d="M37 92h46M20.500 80l11 4M99.500 80l-11 4M37 66c-1-9-3-17-4-26M83 66c1-9 3-17 4-26" />
      <path d="M48 92V82l5-11h14l5 11v10" />
      <path d="M56 41v13M64 41v11" />
      <path {...S} d="M39 90h42M50.500 92V82.500L55 73h10l4.500 9.500V92M47.500 37.500q12.500 8.500 25 0" />
    </>
  ),
  tshirt: (
    <>
      <path d="M46 24 30 31 16 52l13 8 9-9v50h44V51l9 9 13-8-14-21-16-7q-14 12-28 0Z" />
      <path d="M49.500 25.500q10.500 8 21 0" />
      <path {...S} d="M38 98h44M18.500 50l12 7.500M101.500 50l-12 7.500" />
      <path d="M38 51l-2-17M82 51l2-17" />
    </>
  ),
  bottle: (
    <>
      <path d="M48 12h24v14H48zM50.500 26h19v5h-19z" />
      <path d="M50.500 31C44 34 42 39 42 46v58q0 6 6 6h24q6 0 6-6V46c0-7-2-12-8.500-15" />
      <path d="M53 12v14M57.700 12v14M62.300 12v14M67 12v14M42 100h36" />
      <path {...S} d="M46 48v50M74 48v50" />
      <path d="M54 66h12M54 71h12M54 76h8" />
    </>
  ),
  notebook: (
    <>
      <path d="M30 16h50v72H30z" />
      <path d="M80 20h4v72H34v-4M84 24h4v72H38v-4M88 28h4v72H42v-4" />
      <path d="M37 16v72" />
      <path {...S} d="M33.500 19v66" />
      <path d="M46 32h25M46 40h25M46 48h25M46 56h25M46 64h25" strokeWidth={0.8} />
    </>
  ),
  keyboard: (
    <>
      <rect x="6" y="38" width="108" height="42" rx="3" />
      {KEY_ROWS.map((row, r) => {
        const u = 6.4;
        let x = 8.8;
        return row.map((w, i) => {
          const at = x;
          x += w * u;
          return (
            <rect
              key={`${r}-${i}`}
              x={at + 0.5}
              y={42 + r * 6.9}
              width={w * u - 1}
              height={5.9}
              rx="0.8"
              strokeWidth={0.9}
            />
          );
        });
      })}
      <path d="M57 38v-9q0-5 5-5h7M69 21.500h8v5h-8z" />
    </>
  ),
  package: (
    <>
      <path d="M60 20 98 38v44L60 100 22 82V38Z" />
      <path d="M22 38l38 18 38-18M60 56v44" />
      <path d="M41 29l38 18v12" />
      <path {...S} d="M28 46v32l27 13" />
    </>
  ),
};

export function Flat({ icon, className, title }: { icon: PoolIcon; className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={cn("size-16", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinejoin="round"
      strokeLinecap="round"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {DRAWINGS[icon]}
    </svg>
  );
}
