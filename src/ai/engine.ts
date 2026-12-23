// Main-thread handle on the model worker, with a status the interface can show.
import { useSyncExternalStore } from "react";
import type { LabCluster, Reply, Request } from "./worker.ts";

export type EngineStatus =
  | { phase: "idle" | "loading"; loaded: number; total: number }
  | { phase: "ready"; seconds: number }
  | { phase: "failed"; reason: string };

let status: EngineStatus = { phase: "idle", loaded: 0, total: 1 };
const listeners = new Set<() => void>();
const setStatus = (s: EngineStatus) => {
  status = s;
  for (const l of listeners) l();
};
export const engineStatus = () => status;
export const useEngineStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    engineStatus,
    engineStatus,
  );

let worker: Worker | null = null;
let serial = 0;
const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();

function call<T>(m: Omit<Request, "id"> & Record<string, unknown>): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<Reply>) => {
      const d = e.data;
      if ("progress" in d) {
        if (status.phase === "loading") setStatus({ phase: "loading", ...d.progress });
        return;
      }
      const w = waiting.get(d.id);
      waiting.delete(d.id);
      if (d.ok) w?.resolve(d.value as never);
      else w?.reject(new Error(d.error));
    };
    worker.onerror = (e) => {
      for (const w of waiting.values()) w.reject(new Error(e.message || "The model worker stopped."));
      waiting.clear();
    };
  }
  const id = ++serial;
  return new Promise<T>((resolve, reject) => {
    waiting.set(id, { resolve: resolve as never, reject });
    worker!.postMessage({ ...m, id });
  });
}

let ready: Promise<boolean> | null = null;
/** Start loading (once). Resolves to false if the model cannot run here. */
export function preloadModel(): Promise<boolean> {
  if (ready) return ready;
  const t0 = performance.now();
  setStatus({ phase: "loading", loaded: 0, total: 1 });
  ready = call<true>({ op: "load", base: new URL(".", document.baseURI).href }).then(
    () => {
      setStatus({ phase: "ready", seconds: (performance.now() - t0) / 1000 });
      return true;
    },
    (e: Error) => {
      setStatus({ phase: "failed", reason: e.message });
      return false;
    },
  );
  return ready;
}
export function retryModel() {
  if (status.phase === "failed") {
    ready = null;
    void preloadModel();
  }
}

/** Unit vectors for each text, or null when the model is unavailable. */
export async function embed(texts: string[]): Promise<{ vecs: Float32Array[]; ms: number } | null> {
  return (await preloadModel()) ? call({ op: "embed", texts }) : null;
}
export const nearest = (vec: Float32Array, k: number) => call<{ i: number; sim: number }[]>({ op: "nearest", vec, k });
export interface LabResult {
  clusters: LabCluster[];
  total: number;
  ms: number;
  threshold: number;
}
export const runLab = (threshold?: number) => call<LabResult>({ op: "lab", threshold });
export type { LabCluster };
