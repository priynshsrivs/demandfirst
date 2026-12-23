import { lazy, type ComponentType } from "react";

const load = {
  pools: () => import("./Pools"), pool: () => import("./PoolDetail"), buyer: () => import("./Buyer"), maker: () => import("./Maker"), admin: () => import("./Admin"),
  map: () => import("./MapPage"), ai: () => import("./Ai"), pitch: () => import("./Pitch"), missing: () => import("./NotFound"),
};
const page = (f: () => Promise<{ default: ComponentType }>) => lazy(f);
export const PAGES = { pools: page(load.pools), pool: page(load.pool), buyer: page(load.buyer), maker: page(load.maker), admin: page(load.admin), map: page(load.map), ai: page(load.ai), pitch: page(load.pitch), missing: page(load.missing) };
/** Fetch every screen up front, so the demo keeps going if the connection drops. */
export const preloadPages = () => Promise.allSettled([...Object.values(load).map((f) => f()), import("@/data/corpus.json")]);
