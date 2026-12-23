// all-MiniLM-L6-v2 inference: token ids in, one unit-length 384-d vector out.
// Runs one text at a time on purpose. The 8-bit model picks its quantisation
// range per batch, so batching would make a vector depend on its neighbours.
import type { InferenceSession, Tensor } from "onnxruntime-web/wasm";
import { WordPiece } from "./tokenizer.ts";

export const DIM = 384;

type TensorCtor = new (type: "int64", data: BigInt64Array, dims: number[]) => Tensor;

export class MiniLM {
  private readonly session: InferenceSession;
  private readonly TensorClass: TensorCtor;
  private readonly tokenizer: WordPiece;

  constructor(session: InferenceSession, TensorClass: TensorCtor, vocab: string) {
    this.session = session;
    this.TensorClass = TensorClass;
    this.tokenizer = new WordPiece(vocab);
  }

  async embed(text: string): Promise<Float32Array> {
    const ids = this.tokenizer.encode(text);
    const n = ids.length;
    const tensor = (fill: (i: number) => number) =>
      new this.TensorClass(
        "int64",
        BigInt64Array.from({ length: n }, (_, i) => BigInt(fill(i))),
        [1, n],
      );
    const out = await this.session.run({
      input_ids: tensor((i) => ids[i]),
      attention_mask: tensor(() => 1),
      token_type_ids: tensor(() => 0),
    });
    const hidden = out.last_hidden_state.data as Float32Array;
    const v = new Float32Array(DIM);
    for (let t = 0; t < n; t++) for (let d = 0; d < DIM; d++) v[d] += hidden[t * DIM + d];
    return normalise(v);
  }
}

export function normalise(v: Float32Array): Float32Array {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  const n = Math.sqrt(s) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= n;
  return v;
}
