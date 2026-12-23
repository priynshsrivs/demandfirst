import { createContext, useContext } from "react";
import { useLocation } from "react-router-dom";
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
export const TourContext = createContext<Tour>({
  step: null,
  index: 0,
  count: 0,
  length: "full",
  start: () => {},
  go: () => {},
  stop: () => {},
});
export const useTour = () => useContext(TourContext);
export const useTourActive = () => useContext(TourContext).step !== null;
/** What the current step wants this screen to show. After the browser's Back or Forward the address changes first, so for a moment the step belongs to another screen. */
export function useTourView() {
  const { step } = useContext(TourContext),
    { pathname } = useLocation();
  return step?.route === pathname ? (step.view ?? null) : null;
}
