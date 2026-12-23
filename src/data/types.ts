import type { PlaceName } from "./places.ts";
import type { PoolIcon, PriceGuide } from "./catalog.ts";
import type { Standing } from "./risk.ts";

export type Role = "buyer" | "maker" | "admin";
export type PoolStatus = "pooling" | "bidding" | "awarded" | "delivered";
export type Via = "otp" | "deposit";

export interface Pool {
  id: string;
  title: string;
  product: string;
  category: string;
  icon: PoolIcon;
  unit: string;
  units: string;
  summary: string;
  spec: [label: string, value: string][];
  /** verified units needed before an order can be awarded */
  target: number;
  /** the most the pool accepts per unit, platform fee included */
  ceiling: number;
  /** null for a pool nobody has costed yet */
  guide: PriceGuide | null;
  openedAt: number;
  closesAt: number;
  status: PoolStatus;
  /** Verified demand only: units by the most each buyer will pay, fee included, highest first. */
  limits: [limit: number, units: number][];
  /** Verified buyers only. */
  buyers: number;
  places: Partial<Record<PlaceName, number>>;
  via: { otp: number; deposit: number };
  /** Listed but never counted anywhere. */
  excluded: { unverified: number; flagged: number };
  award: Award | null;
  paidUnits: number;
  createdByYou?: boolean;
}

export interface Award {
  quoteId: string;
  at: number;
  /** price per unit before the platform fee */
  price: number;
  /** verified units whose limit covers the final price */
  units: number;
}

export interface Maker {
  id: string;
  name: string;
  city: string;
  rating: number;
  orders: number;
}

export interface Quote {
  id: string;
  poolId: string;
  makerId: string;
  /** per unit, freight to campus included, before the platform fee */
  price: number;
  days: number;
  note: string;
  at: number;
  history: { price: number; at: number }[];
}

/** A demand you wrote. Other people's wording is never stored in the browser state. */
export interface Demand {
  id: string;
  text: string;
  limit: number;
  qty: number;
  place: PlaceName;
  at: number;
  poolId: string | null;
}

export interface Membership {
  poolId: string;
  demandId: string;
  qty: number;
  limit: number;
  place: PlaceName;
  standing: Standing;
  joinedAt: number;
  paid: Receipt | null;
}

export interface Receipt {
  at: number;
  unitPrice: number;
  qty: number;
  goods: number;
  fee: number;
  total: number;
  ref: string;
}

export interface Activity {
  id: string;
  poolId: string | null;
  at: number;
  kind: "join" | "quote" | "award" | "pay" | "pool" | "flag";
  text: string;
}

/** Only in a shared session: what the server says about it and about your seat. */
export interface LiveInfo {
  id: string;
  /** goes up with every change, so an old answer never replaces a newer one */
  rev: number;
  expiresAt: number;
  seat: { admin: boolean; buyer: boolean; maker: boolean };
  people: number;
  /** the join codes, sent to the host only */
  codes: { buyer: string; maker: string } | null;
}

export interface AppState {
  live?: LiveInfo;
  version: number;
  seededAt: number;
  role: Role;
  /** Only the last two digits of a phone number are ever kept. */
  you: { via: Via | null; phoneEnd: string | null };
  /** the manufacturer you act as */
  makerId: string;
  pools: Pool[];
  makers: Maker[];
  quotes: Quote[];
  demands: Demand[];
  memberships: Membership[];
  activity: Activity[];
}
