// Writes src/ui/icons.tsx: only the Phosphor icons this site uses, as plain paths.
// Not part of the build, and the icon set is not a dependency. To add an icon, list it below, then:
//   npm pack @phosphor-icons/core, unpack it somewhere, and
//   node scripts/build-icons.ts <that folder>
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Small controls: one solid line. */
const LINE: Record<string, string> = {
  ArrowRight: "arrow-right",
  ArrowLeft: "arrow-left",
  ArrowDown: "arrow-down",
  ChevronDown: "caret-down",
  ChevronLeft: "caret-left",
  Check: "check",
  X: "x",
  Minus: "minus",
  Menu: "list",
  Reset: "arrow-counter-clockwise",
  Spinner: "circle-notch",
};
const SOLID: Record<string, string> = { Play: "play" };
/** Pictures: a line in the text colour over a marigold fill. */
const DUO: Record<string, string> = {
  Sun: "sun",
  Moon: "moon",
  Bag: "shopping-bag",
  Factory: "factory",
  Shield: "shield-check",
  ShieldAlert: "shield-warning",
  People: "users-three",
  Pin: "map-pin",
  MapFold: "map-trifold",
  Test: "exam",
  Coins: "hand-coins",
  QrCode: "qr-code",
  Message: "chat-circle-text",
  Messages: "chats-circle",
  Info: "info",
  Alert: "warning-circle",
  Tray: "tray",
  Package: "package",
  SignOut: "sign-out",
  Clock: "clock-countdown",
  Tag: "tag",
  Truck: "truck",
  Trophy: "trophy",
  Phone: "device-mobile",
  Bulb: "lightbulb",
  Receipt: "receipt",
  Pencil: "pencil-simple-line",
  Lower: "trend-down",
  Done: "check-circle",
  Copy: "copy",
  Ruler: "ruler",
  Search: "magnifying-glass",
  Lock: "lock-key",
  Egg: "egg",
};

const root = path.join(process.argv[2] ?? "", "assets");
const read = (style: string, name: string) => {
  const file = style === "regular" ? name : `${name}-${style}`;
  const svg = readFileSync(path.join(root, style, `${file}.svg`), "utf8");
  const all = [...svg.matchAll(/<path d="([^"]+)"([^>]*)>/g)];
  if (!all.length || /<(?!\/?(svg|path)\b)/.test(svg)) throw new Error(`${file} is not made of paths only`);
  return {
    line: all
      .filter((m) => !m[2].includes("opacity"))
      .map((m) => m[1])
      .join(""),
    fill: all
      .filter((m) => m[2].includes("opacity"))
      .map((m) => m[1])
      .join(""),
  };
};
const rows = [
  ...Object.entries(LINE).map(([as, n]) => [as, read("bold", n)] as const),
  ...Object.entries(SOLID).map(([as, n]) => [as, read("fill", n)] as const),
  ...Object.entries(DUO).map(([as, n]) => [as, read("duotone", n)] as const),
];
writeFileSync(
  "src/ui/icons.tsx",
  `// Phosphor Icons, https://phosphoricons.com, MIT licence, copyright Phosphor Icons.
// Written by scripts/build-icons.ts. Do not edit by hand.
import type { SVGProps } from "react";

/** The name is there for the style sheet: an arrow moves differently from a bin. */
const icon = (name: string, line: string, fill?: string) =>
  function Icon(p: SVGProps<SVGSVGElement>) {
    return (
      <svg data-i={name} viewBox="0 0 256 256" width="1em" height="1em" fill="currentColor" aria-hidden {...p}>
        {fill && <path className="duo" d={fill} />}
        <path d={line} />
      </svg>
    );
  };
export type Icon = ReturnType<typeof icon>;

${rows.map(([as, p]) => `export const ${as} = /*#__PURE__*/ icon(\n  "${as}",\n  "${p.line}",${p.fill ? `\n  "${p.fill}",` : ""}\n);`).join("\n")}
`,
);
console.log(`${rows.length} icons`);
