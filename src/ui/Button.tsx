import type { ComponentProps } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { cn } from "@/lib/utils";

const BASE =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold leading-none transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 [&_svg]:size-[1.2em] [&_svg]:shrink-0";
const KIND = {
  solid:
    "bg-strong text-on-strong enabled:hover:bg-strong-deep [a&]:hover:bg-strong-deep dark:[--duo:rgb(255_255_255/0.55)]",
  sun: "bg-accent text-on-accent enabled:hover:bg-accent-deep [a&]:hover:bg-accent-deep [--duo:rgb(255_255_255/0.7)]",
  line: "border-[1.5px] border-rim bg-surface text-ink enabled:hover:border-ink [a&]:hover:border-ink",
  quiet: "text-ink enabled:hover:bg-tint [a&]:hover:bg-tint",
  /** on the navy bars */
  deep: "text-on-deep enabled:hover:bg-deep-line [a&]:hover:bg-deep-line",
};
const SIZE = {
  sm: "min-h-10 px-3.5 text-[0.9375rem]",
  md: "min-h-12 px-5 text-base",
  lg: "min-h-14 rounded-lg px-7 text-[1.0625rem]",
  icon: "size-11 rounded-full text-lg",
};
interface Look {
  kind?: keyof typeof KIND;
  size?: keyof typeof SIZE;
}

export function Button({
  kind = "solid",
  size = "md",
  className,
  type = "button",
  ...p
}: Look & ComponentProps<"button">) {
  return <button type={type} className={cn(BASE, KIND[kind], SIZE[size], className)} {...p} />;
}
export function ButtonLink({ kind = "solid", size = "md", className, ...p }: Look & LinkProps) {
  return <Link className={cn(BASE, KIND[kind], SIZE[size], className)} {...p} />;
}
