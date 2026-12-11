import type { Chunk } from "./chunk";

const STOP = new Set(
  "a an and are as at be but by for from has have how i if in into is it its of on or that the their them then there these they this to was were what when where which who why will with you your".split(" "),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export interface Ranked {
  chunk: Chunk;
  score: number;
}

/** Okapi BM25 over the given chunks (k1 = 1.2, b = 0.75). */
export function bm25(query: string, chunks: Chunk[], k = 20): Ranked[] {
  const terms = [...new Set(tokenize(query))];
  if (!terms.length || !chunks.length) return [];
  const docs = chunks.map((c) => tokenize(c.text));
  const avg = docs.reduce((a, d) => a + d.length, 0) / docs.length || 1;
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const N = docs.length;
  return docs
    .map((d, i) => {
      const tf = new Map<string, number>();
      for (const t of d) tf.set(t, (tf.get(t) ?? 0) + 1);
      let s = 0;
      for (const t of terms) {
        const f = tf.get(t);
        if (!f) continue;
        const idf = Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
        s += (idf * f * 2.2) / (f + 1.2 * (1 - 0.75 + (0.75 * d.length) / avg));
      }
      return { chunk: chunks[i], score: s };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

/** Reciprocal rank fusion (k = 60). */
export function rrf(lists: Ranked[][], k = 60): Ranked[] {
  const acc = new Map<string, Ranked>();
  for (const list of lists) {
    list.forEach((r, rank) => {
      const prev = acc.get(r.chunk.id);
      acc.set(r.chunk.id, { chunk: r.chunk, score: (prev?.score ?? 0) + 1 / (k + rank + 1) });
    });
  }
  return [...acc.values()].sort((a, b) => b.score - a.score);
}
