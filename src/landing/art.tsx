import small from "@/assets/art/hoodie-720.avif";
import large from "@/assets/art/hoodie-1200.avif";
import smallWebp from "@/assets/art/hoodie-720.webp";
import largeWebp from "@/assets/art/hoodie-1200.webp";
import { cn } from "@/lib/utils";

/** The hoodie of the story, large. A 3D model made and rendered for this project (art/). */
export function Garment({
  sizes,
  alt,
  eager,
  className,
}: {
  sizes: string;
  alt: string;
  eager?: boolean;
  className?: string;
}) {
  return (
    <picture>
      <source type="image/avif" srcSet={`${small} 720w, ${large} 1200w`} sizes={sizes} />
      <source type="image/webp" srcSet={`${smallWebp} 720w, ${largeWebp} 1200w`} sizes={sizes} />
      <img
        src={smallWebp}
        width={1200}
        height={1500}
        alt={alt}
        draggable={false}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        className={className}
      />
    </picture>
  );
}

/** Where the money in a ₹610 hoodie goes. An example breakdown, not a factory's quote. */
export interface CostLine {
  id: string;
  name: string;
  cost: number;
  /** for the parts you can see: a short name, and where on the picture it sits */
  pin?: { name: string; at: string; left?: boolean };
}
// The places are classes, because the page's HTML may not carry inline styles.
export const COSTS: CostLine[] = [
  {
    id: "fleece",
    name: "Brushed fleece, 320 GSM",
    cost: 268,
    pin: { name: "Fleece", at: "left-[29%] top-[38%]", left: true },
  },
  { id: "sewing", name: "Cutting and stitching", cost: 128, pin: { name: "Stitching", at: "left-[63%] top-[72.5%]" } },
  {
    id: "trim",
    name: "Rib, drawcord and label",
    cost: 42,
    pin: { name: "Rib, cord", at: "left-[45.5%] top-[64.5%]", left: true },
  },
  {
    id: "lettering",
    name: "Embroidered lettering",
    cost: 38,
    pin: { name: "Lettering", at: "left-[61%] top-[46%]" },
  },
  { id: "setup", name: "Pattern and setup, shared by 500", cost: 45 },
  { id: "freight", name: "Packing and freight to campus", cost: 34 },
  { id: "margin", name: "Factory margin", cost: 55 },
];
/** From the top of the hoodie down, the order in which they appear. */
export const PINS = COSTS.flatMap((c) => (c.pin ? [{ id: c.id, cost: c.cost, ...c.pin }] : [])).sort(
  (a, b) => top(a.at) - top(b.at),
);
function top(at: string) {
  return Number(/top-\[([\d.]+)%/.exec(at)![1]);
}

/** One part of the hoodie and what it costs. The parent holds the picture. */
export function Pin({ name, cost, at, left, className }: (typeof PINS)[number] & { className?: string }) {
  return (
    <div data-pin className={cn("absolute", at, className)}>
      <span className="absolute -left-2 -top-2 size-4 rounded-full border-[3px] border-white bg-accent" />
      <span
        className={cn(
          "absolute flex -translate-y-1/2 items-baseline gap-2 whitespace-nowrap rounded-full bg-white px-3.5 py-2 text-[0.9375rem] font-semibold leading-none text-on-accent shadow-lift max-sm:px-2.5 max-sm:py-1.5 max-sm:text-[0.8125rem] max-[24rem]:flex-col max-[24rem]:gap-1 max-[24rem]:rounded-xl",
          left ? "right-4" : "left-4",
        )}
      >
        {name} <span className="num">₹{cost}</span>
      </span>
    </div>
  );
}

/** The hoodie on its circle, with every visible part priced. */
export function CostedHoodie() {
  return (
    <div className="relative mx-auto aspect-[4/5] w-full max-w-[27rem]">
      <span className="absolute inset-x-0 top-1/2 aspect-square w-full -translate-y-1/2 rounded-full bg-accent" />
      <Garment
        sizes="(min-width: 768px) 432px, 90vw"
        alt="The navy hoodie, with a price on each part."
        className="absolute inset-0 size-full"
      />
      {PINS.map((p) => (
        <Pin key={p.id} {...p} />
      ))}
    </div>
  );
}
