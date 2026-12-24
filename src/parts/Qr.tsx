import { useMemo } from "react";
import { encode } from "uqr";

/** Always dark on white with a wide margin, in both themes, because phone cameras need it. */
export function Qr({ text, label, className }: { text: string; label: string; className?: string }) {
  const { d, size } = useMemo(() => {
    const q = encode(text, { ecc: "M", border: 0 });
    let path = "";
    q.data.forEach((row, y) =>
      row.forEach((on, x) => {
        if (on) path += `M${x} ${y}h1v1h-1z`;
      }),
    );
    return { d: path, size: q.size };
  }, [text]);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`-4 -4 ${size + 8} ${size + 8}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect x="-4" y="-4" width={size + 8} height={size + 8} fill="#fff" />
      <path d={d} fill="#14203a" />
    </svg>
  );
}
