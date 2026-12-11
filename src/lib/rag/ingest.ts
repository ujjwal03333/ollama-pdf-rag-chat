import { createHash } from "node:crypto";
import { chunkPages } from "./chunk";
import type { Embedder } from "./embeddings";
import { extractPdfPages } from "./pdf";
import type { DocumentStore } from "./store";

export class IngestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Extract → chunk per page → embed → store. Document id is a content hash, so re-uploads replace. */
export async function ingestFile(
  file: { name: string; bytes: Uint8Array },
  store: DocumentStore,
  embedder: Embedder,
  extract: (data: Uint8Array) => Promise<string[]> = extractPdfPages,
) {
  const lower = file.name.toLowerCase();
  let pages: string[];
  if (lower.endsWith(".pdf")) {
    try {
      pages = await extract(file.bytes);
    } catch (err) {
      throw new IngestError(`Could not read PDF: ${(err as Error).message}`, 422);
    }
  } else if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    pages = [new TextDecoder().decode(file.bytes)];
  } else {
    throw new IngestError("Upload a .pdf, .txt or .md file.", 415);
  }
  const chunks = chunkPages(pages, docId(file.bytes));
  if (!chunks.length) {
    throw new IngestError("No extractable text. Scanned PDFs need OCR first.", 422);
  }
  return store.add({ id: docId(file.bytes), name: file.name, pages: pages.length }, chunks, embedder);
}

export function docId(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex").slice(0, 16);
}
