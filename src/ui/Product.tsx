import type { PoolIcon } from "@/data/catalog";
import { useGlide } from "@/lib/motion";
import { cn } from "@/lib/utils";

// 3D renders of the six things a pool can be about, made for this project (art/products.py).
const FILES = import.meta.glob<string>("@/assets/products/*", { eager: true, query: "?url", import: "default" });
const file = (name: string) => FILES[`/src/assets/products/${name}`];
const set = (icon: PoolIcon, ext: string) => `${file(`${icon}-320.${ext}`)} 320w, ${file(`${icon}-640.${ext}`)} 640w`;

/** A product on its coloured tile. Decoration: the product's name is always in the text beside it. */
export function Product({
  icon,
  sizes = "7rem",
  eager,
  crop,
  glide,
  className,
}: {
  icon: PoolIcon;
  /** how wide it is drawn, so the browser fetches the right file */
  sizes?: string;
  eager?: boolean;
  /** fill a tile that is not square, keeping the top of the picture */
  crop?: boolean;
  /** a name shared with the same picture on another page: it glides from one to the other */
  glide?: string;
  className?: string;
}) {
  return (
    <span ref={useGlide(glide, "picture")} className={cn("tile aspect-square", className)}>
      <picture className="contents">
        <source type="image/avif" srcSet={set(icon, "avif")} sizes={sizes} />
        <img
          src={file(`${icon}-320.webp`)}
          srcSet={set(icon, "webp")}
          sizes={sizes}
          width={640}
          height={640}
          alt=""
          draggable={false}
          loading={eager ? "eager" : "lazy"}
          decoding={eager ? "sync" : "async"}
          className={cn("absolute inset-0 size-full", crop ? "object-cover object-top" : "object-contain")}
        />
      </picture>
    </span>
  );
}
