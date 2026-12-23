import hoodieA720 from "@/assets/art/hoodie-720.avif";
import hoodieA1200 from "@/assets/art/hoodie-1200.avif";
import hoodieW720 from "@/assets/art/hoodie-720.webp";
import hoodieW1200 from "@/assets/art/hoodie-1200.webp";
import xrayA720 from "@/assets/art/xray-720.avif";
import xrayA1200 from "@/assets/art/xray-1200.avif";
import xrayW720 from "@/assets/art/xray-720.webp";
import xrayW1200 from "@/assets/art/xray-1200.webp";

// Two renders of one 3D model from one camera: the finished garment, and the same
// garment with its seams, stitches and the buyers' own words showing through.
const SET = {
  hoodie: {
    avif: `${hoodieA720} 720w, ${hoodieA1200} 1200w`,
    webp: `${hoodieW720} 720w, ${hoodieW1200} 1200w`,
    src: hoodieW720,
  },
  xray: { avif: `${xrayA720} 720w, ${xrayA1200} 1200w`, webp: `${xrayW720} 720w, ${xrayW1200} 1200w`, src: xrayW720 },
};
export function Garment({
  layer,
  sizes,
  alt,
  eager,
  className,
}: {
  layer: keyof typeof SET;
  sizes: string;
  alt: string;
  eager?: boolean;
  className?: string;
}) {
  const s = SET[layer];
  return (
    <picture>
      <source type="image/avif" srcSet={s.avif} sizes={sizes} />
      <source type="image/webp" srcSet={s.webp} sizes={sizes} />
      <img
        src={s.src}
        width={1200}
        height={1500}
        alt={alt}
        draggable={false}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager && layer === "hoodie" ? "high" : undefined}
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
  short?: string;
  cost: number;
  detail: string;
  at: [number, number][];
}
export const COSTS: CostLine[] = [
  {
    id: "fleece",
    name: "Brushed fleece, 320 GSM",
    short: "Fleece",
    cost: 268,
    detail: "Front, back, sleeves and hood",
    at: [
      [363, 749],
      [172, 843],
    ],
  },
  {
    id: "sewing",
    name: "Cutting and stitching",
    short: "Stitching",
    cost: 128,
    detail: "504 overlock seams, 301 lockstitch pocket",
    at: [
      [284, 565],
      [678, 830],
      [601, 1010],
      [712, 447],
      [642, 897],
      [594, 208],
    ],
  },
  {
    id: "trim",
    name: "Rib, drawcord and label",
    short: "Rib, cord",
    cost: 42,
    detail: "2×2 rib at cuffs and hem",
    at: [
      [352, 1078],
      [100, 1157],
      [551, 690],
      [505, 420],
    ],
  },
  {
    id: "lettering",
    name: "Embroidered lettering",
    short: "Lettering",
    cost: 38,
    detail: "Satin stitch, 22 cm wide",
    at: [[506, 565]],
  },
  {
    id: "setup",
    name: "Pattern and setup, shared by 500",
    cost: 45,
    detail: "₹22,500 once, split across the order",
    at: [],
  },
  { id: "freight", name: "Packing and freight to campus", cost: 34, detail: "Packed by size, by campus", at: [] },
  { id: "margin", name: "Factory margin", cost: 55, detail: "9% of the price", at: [] },
];
