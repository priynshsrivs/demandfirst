import type { Attributes } from "@/lib/attributes";

export type Role = "buyer" | "maker" | "admin";
export type PoolStatus = "pooling" | "bidding" | "awarded" | "delivered";
export type Verification = "otp" | "deposit" | "unverified" | "flagged";

export interface Location {
  name: string; // campus or city
  city: string;
  lat: number;
  lng: number;
  buyers: number;
}

export interface Tier {
  qty: number;
  price: number;
}

export interface Pool {
  id: string;
  title: string;
  product: string;
  category: string;
  summary: string;
  icon: "shirt" | "bottle" | "notebook" | "keyboard" | "package";
  targetQty: number;
  buyers: number;
  units: number;
  maxPrice: number;
  deadline: number;
  createdAt: number;
  status: PoolStatus;
  tiers: Tier[];
  locations: Location[];
  verification: { otp: number; deposit: number; unverified: number; flagged: number };
  awardedQuoteId: string | null;
  awardedAt: number | null;
  paidUnits: number;
  createdByYou?: boolean;
}

export interface Demand {
  id: string;
  poolId: string | null;
  author: string;
  text: string;
  budget: number;
  quantity: number;
  city: string;
  createdAt: number;
  verification: Verification;
  attrs: Attributes;
  mine?: boolean;
}

export interface Maker {
  id: string;
  name: string;
  city: string;
  rating: number;
  completedOrders: number;
  verified: boolean;
  plan: "free" | "pro";
  /** hidden reserve price per pool, used to simulate rival bidders */
  floors?: Record<string, number>;
}

export interface Quote {
  id: string;
  poolId: string;
  makerId: string;
  price: number;
  deliveryDays: number;
  note: string;
  createdAt: number;
  history: { price: number; at: number }[];
}

export interface Membership {
  poolId: string;
  demandId: string;
  units: number;
  joinedAt: number;
  verifiedVia: "otp" | "deposit";
  paid: { at: number; unitPrice: number; commission: number; total: number; ref: string } | null;
}

export interface Activity {
  id: string;
  poolId: string | null;
  at: number;
  text: string;
  kind: "join" | "quote" | "award" | "pay" | "pool" | "system";
}

export interface DemoState {
  version: number;
  seededAt: number;
  role: Role;
  you: { name: string; phone: string | null; verifiedVia: "otp" | "deposit" | null; depositPaid: boolean };
  youMakerId: string;
  pools: Pool[];
  demands: Demand[];
  makers: Maker[];
  quotes: Quote[];
  memberships: Membership[];
  activity: Activity[];
  history: { month: string; gmv: number; commission: number }[];
}

export const COMMISSION_RATE = 0.05;
export const DEPOSIT_AMOUNT = 49;
