// Runs the exact browser runtime (onnxruntime-web, WASM, one thread) in Node, so
// every number we publish comes from the same kernels a visitor's browser uses.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { DIM, MiniLM } from "../../src/ai/minilm.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE = path.join(ROOT, "node_modules/.cache/demandfirst-embeddings");

export async function loadMiniLM(): Promise<MiniLM> {
  const ort = await import("onnxruntime-web/wasm");
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = pathToFileURL(path.join(ROOT, "node_modules/onnxruntime-web/dist/")).href;
  const session = await ort.InferenceSession.create(
    readFileSync(path.join(ROOT, "public/model/minilm-l6-v2-q8.onnx")),
    { executionProviders: ["wasm"] },
  );
  return new MiniLM(session, ort.Tensor as never, readFileSync(path.join(ROOT, "public/model/vocab.txt"), "utf8"));
}

const keyOf = (t: string) => createHash("sha256").update(t).digest("hex").slice(0, 24);

/** Embed many texts, cached on disk by content, spread over a few worker threads. */
export async function embedAll(texts: string[]): Promise<Float32Array[]> {
  mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, "minilm-q8.json");
  const cache: Record<string, string> = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const todo = [...new Set(texts)].filter((t) => !cache[keyOf(t)]);
  if (todo.length) {
    const n = Math.min(6, Math.max(1, availableParallelism() - 2), Math.ceil(todo.length / 40));
    await Promise.all(
      Array.from(
        { length: n },
        (_, w) =>
          new Promise<void>((resolve, reject) => {
            const mine = todo.filter((_, i) => i % n === w);
            const worker = new Worker(new URL(import.meta.url));
            worker.on("message", (vs: Float32Array[]) => {
              vs.forEach((v, i) => {
                cache[keyOf(mine[i])] = Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString("base64");
              });
              void worker.terminate();
              resolve();
            });
            worker.on("error", reject);
            worker.postMessage(mine);
          }),
      ),
    );
    writeFileSync(file, JSON.stringify(cache));
  }
  return texts.map((t) => {
    const b = Buffer.from(cache[keyOf(t)], "base64");
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + DIM * 4));
  });
}

if (!isMainThread && parentPort) {
  parentPort.on("message", async (texts: string[]) => {
    const model = await loadMiniLM();
    const out: Float32Array[] = [];
    for (const t of texts) out.push(await model.embed(t));
    parentPort!.postMessage(out);
  });
}
