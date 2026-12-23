// BERT uncased WordPiece tokenizer, written for all-MiniLM-L6-v2.
// Checked token-for-token against the reference implementation in
// tokenizer.test.ts, so the browser needs no tokenizer library.

const CLS = 101,
  SEP = 102,
  UNK = 100;
const MAX_WORD = 100;

const isWhitespace = (c: string) => c === " " || c === "\t" || c === "\n" || c === "\r" || /\p{Zs}/u.test(c);
const isControl = (c: string) => c !== "\t" && c !== "\n" && c !== "\r" && /[\p{Cc}\p{Cf}]/u.test(c);
function isPunctuation(c: string) {
  const p = c.codePointAt(0)!;
  if ((p >= 33 && p <= 47) || (p >= 58 && p <= 64) || (p >= 91 && p <= 96) || (p >= 123 && p <= 126)) return true;
  return /\p{P}/u.test(c);
}
function isCjk(c: string) {
  const p = c.codePointAt(0)!;
  return (
    (p >= 0x4e00 && p <= 0x9fff) ||
    (p >= 0x3400 && p <= 0x4dbf) ||
    (p >= 0x20000 && p <= 0x2ceaf) ||
    (p >= 0xf900 && p <= 0xfaff) ||
    (p >= 0x2f800 && p <= 0x2fa1f)
  );
}

export class WordPiece {
  private readonly vocab = new Map<string, number>();

  constructor(vocabText: string) {
    vocabText.split(/\r?\n/).forEach((t, i) => {
      if (t) this.vocab.set(t, i);
    });
    if (this.vocab.size < 30_000) throw new Error("Vocabulary file is incomplete.");
  }

  /** Lower-case, strip accents, split on whitespace and punctuation. */
  words(text: string): string[] {
    let clean = "";
    for (const c of text) {
      if (c === "\u0000" || c === "\ufffd" || isControl(c)) continue;
      clean += isWhitespace(c) ? " " : isCjk(c) ? ` ${c} ` : c;
    }
    const folded = clean
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Mn}/gu, "");
    const out: string[] = [];
    let cur = "";
    const flush = () => {
      if (cur) {
        out.push(cur);
        cur = "";
      }
    };
    for (const c of folded) {
      if (c === " ") flush();
      else if (isPunctuation(c)) {
        flush();
        out.push(c);
      } else cur += c;
    }
    flush();
    return out;
  }

  /** Token ids with [CLS] and [SEP], truncated to maxLen. */
  encode(text: string, maxLen = 128): number[] {
    const ids: number[] = [];
    for (const word of this.words(text)) {
      const chars = [...word];
      if (chars.length > MAX_WORD) {
        ids.push(UNK);
        continue;
      }
      const pieces: number[] = [];
      let start = 0;
      while (start < chars.length) {
        let end = chars.length,
          id: number | undefined;
        while (start < end) {
          const piece = (start > 0 ? "##" : "") + chars.slice(start, end).join("");
          id = this.vocab.get(piece);
          if (id !== undefined) break;
          end--;
        }
        if (id === undefined) {
          pieces.length = 0;
          pieces.push(UNK);
          break;
        }
        pieces.push(id);
        start = end;
      }
      ids.push(...pieces);
    }
    return [CLS, ...ids.slice(0, maxLen - 2), SEP];
  }
}
