import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { cn } from "@/lib/utils";

const BASE =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-sm font-medium leading-none transition-colors duration-150 disabled:opacity-50 aria-disabled:opacity-50 [&_svg]:size-[1.1em] [&_svg]:shrink-0";
const KIND = {
  solid: "bg-accent text-on-accent enabled:hover:bg-accent-deep [a&]:hover:bg-accent-deep",
  line: "border border-edge text-ink enabled:hover:border-ink enabled:hover:bg-tint [a&]:hover:border-ink [a&]:hover:bg-tint",
  quiet: "text-ink enabled:hover:bg-tint [a&]:hover:bg-tint",
};
const SIZE = {
  sm: "min-h-9 px-3 text-sm",
  md: "min-h-11 px-4 text-[0.9375rem]",
  lg: "min-h-13 px-6 text-base",
  icon: "size-11",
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
}: Look & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={cn(BASE, KIND[kind], SIZE[size], className)} {...p} />;
}
export function ButtonLink({ kind = "solid", size = "md", className, ...p }: Look & LinkProps) {
  return <Link className={cn(BASE, KIND[kind], SIZE[size], className)} {...p} />;
}
export function ButtonAnchor({
  kind = "line",
  size = "md",
  className,
  ...p
}: Look & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={cn(BASE, KIND[kind], SIZE[size], className)} {...p} />;
}
