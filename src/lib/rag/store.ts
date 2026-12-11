import { promises as fs } from "node:fs";
import path from "node:path";
import type { Chunk } from "./chunk";
import type { Embedder } from "./embeddings";
import { bm25, cosine, rrf, type Ranked } from "./search";

export interface DocumentInfo {
  id: string;
  name: string;
  pages: number;
  chunks: number;
  embeddingModel: string;
  addedAt: string;
}

interface Entry {
  chunk: Chunk;
  vector: number[];
}

interface Snapshot {
  docs: DocumentInfo[];
  entries: Entry[];
}

/**
 * Small local vector store: chunks + embeddings in memory, persisted as JSON
 * (default .data/rag-index.json) so uploads survive restarts. Brute-force
 * cosine search is fine for a personal library of a few thousand chunks.
 */
export class DocumentStore {
  private docs = new Map<string, DocumentInfo>();
  private entries: Entry[] = [];
  private loaded = false;

  constructor(private readonly file: string | null) {}

  private async load() {
    if (this.loaded) return;
    this.loaded = true;
    if (!this.file) return;
    try {
      const snap = JSON.parse(await fs.readFile(this.file, "utf8")) as Snapshot;
      this.docs = new Map(snap.docs.map((d) => [d.id, d]));
      this.entries = snap.entries;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  }

  private async save() {
    if (!this.file) return;
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const snap: Snapshot = { docs: [...this.docs.values()], entries: this.entries };
    const tmp = `${this.file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(snap));
    await fs.rename(tmp, this.file);
  }

  async list(): Promise<DocumentInfo[]> {
    await this.load();
    return [...this.docs.values()].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }

  async add(info: Omit<DocumentInfo, "chunks" | "addedAt" | "embeddingModel">, chunks: Chunk[], embedder: Embedder) {
    await this.load();
    const vectors = await embedder.embed(chunks.map((c) => c.text));
    this.entries = this.entries.filter((e) => e.chunk.docId !== info.id);
    chunks.forEach((chunk, i) => this.entries.push({ chunk, vector: vectors[i] }));
    const doc: DocumentInfo = {
      ...info,
      chunks: chunks.length,
      embeddingModel: embedder.model,
      addedAt: new Date().toISOString(),
    };
    this.docs.set(info.id, doc);
    await this.save();
    return doc;
  }

  async remove(id: string): Promise<boolean> {
    await this.load();
    const existed = this.docs.delete(id);
    this.entries = this.entries.filter((e) => e.chunk.docId !== id);
    if (existed) await this.save();
    return existed;
  }

  /**
   * Hybrid search: cosine over embeddings + BM25 over text, fused with RRF.
   * Only chunks embedded with the same model as the query are compared.
   */
  async search(query: string, embedder: Embedder, { topK = 4, candidates = 20, docIds }: { topK?: number; candidates?: number; docIds?: string[] } = {}): Promise<Ranked[]> {
    await this.load();
    const pool = this.entries.filter(
      (e) =>
        (!docIds || docIds.includes(e.chunk.docId)) &&
        this.docs.get(e.chunk.docId)?.embeddingModel === embedder.model,
    );
    if (!pool.length) return [];
    const [q] = await embedder.embed([query]);
    const dense = pool
      .map((e) => ({ chunk: e.chunk, score: cosine(q, e.vector) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, candidates);
    const lexical = bm25(query, pool.map((e) => e.chunk), candidates);
    return rrf([dense, lexical]).slice(0, topK);
  }
}

const globalStore = globalThis as unknown as { __ragStore?: DocumentStore };

export function getStore(): DocumentStore {
  globalStore.__ragStore ??= new DocumentStore(
    path.join(process.env.RAG_DATA_DIR ?? path.join(process.cwd(), ".data"), "rag-index.json"),
  );
  return globalStore.__ragStore;
}
