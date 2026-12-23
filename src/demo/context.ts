import { createContext, useContext } from "react";
import type { TourStep } from "./steps";

export interface Tour {
  /** null when the guided demo is not running */
  step: TourStep | null;
  index: number;
  count: number;
  length: "full" | "short";
  start(length?: "full" | "short"): void;
  go(index: number): void;
  stop(): void;
}
export const TourContext = createContext<Tour>({ step: null, index: 0, count: 0, length: "full", start: () => {}, go: () => {}, stop: () => {} });
export const useTour = () => useContext(TourContext);
export const useTourActive = () => useContext(TourContext).step !== null;
/** What the current step wants a given screen to show. */
export const useTourView = () => useContext(TourContext).step?.view ?? null;
