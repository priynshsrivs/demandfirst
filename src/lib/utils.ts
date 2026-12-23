import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
/** ₹610, ₹30.50, ₹3,05,000 (Indian digit grouping; paise only when present). */
export const formatINR = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? inr0.format(r) : inr2.format(r);
};
export const formatNum = (n: number) => new Intl.NumberFormat("en-IN").format(n);

export function timeLeft(deadline: number, now = Date.now()) {
  const ms = Math.max(0, deadline - now);
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return { ms, d, h, m, s, label: ms === 0 ? "Closed" : d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m ${s}s` };
}

export function timeAgo(t: number, now = Date.now()) {
  const s = Math.max(1, Math.round((now - t) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}
