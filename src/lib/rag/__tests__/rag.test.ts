import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chunkPages, chunkText } from "../chunk";
import { OllamaEmbedder, OllamaError } from "../embeddings";
import { IngestError, ingestFile } from "../ingest";
import { extractPdfPages } from "../pdf";
import { buildContext } from "../prompt";
import { bm25, rrf, tokenize } from "../search";
import { DocumentStore } from "../store";
import { sourcesFromAnnotations } from "@/components/chat/message-sources";
import { FakeEmbedder, makePdf } from "./helpers";

describe("chunking", () => {
  it("keeps chunks under size with stable ids", () => {
    const text = Array.from({ length: 8 }, (_, i) => `Para ${i} `.repeat(15)).join("\n\n");
    const chunks = chunkText(text, "d", { size: 300, overlap: 50 });
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach((c, i) => {
      expect(c.id).toBe(`d#${i}`);
      expect(c.text.length).toBeLessThanOrEqual(300);
    });
  });
  it("records page numbers and keeps indices global across pages", () => {
    const chunks = chunkPages(["page one text", "page two text"], "d");
    expect(chunks.map((c) => [c.id, c.page])).toEqual([
      ["d#0", 1],
      ["d#1", 2],
    ]);
  });
  it("rejects overlap >= size", () => {
    expect(() => chunkText("x", "d", { size: 5, overlap: 5 })).toThrow();
  });
});

describe("search helpers", () => {
  it("tokenizes without stopwords", () => {
    expect(tokenize("What is the refund window?")).toEqual(["refund", "window"]);
  });
  it("bm25 ranks the rare-term chunk first and rrf merges lists", () => {
    const a = { id: "a", docId: "x", index: 0, text: "refund window is 30 days" };
    const b = { id: "b", docId: "x", index: 1, text: "shipping takes days" };
    expect(bm25("refund", [a, b])[0].chunk.id).toBe("a");
    const fused = rrf([
      [{ chunk: a, score: 1 }, { chunk: b, score: 0.5 }],
      [{ chunk: b, score: 1 }],
    ]);
    expect(fused[0].chunk.id).toBe("b");
  });
});

describe("OllamaEmbedder", () => {
  it("batches requests to /api/embed", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const { input } = JSON.parse(String(init?.body)) as { input: string[] };
      return Response.json({ embeddings: input.map(() => [1, 0]) });
    });
    const e = new OllamaEmbedder("http://ollama:11434/", "nomic-embed-text", fetchMock as typeof fetch, 2);
    expect(await e.embed(["a", "b", "c"])).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://ollama:11434/api/embed");
  });
  it("explains a missing model and an unreachable server", async () => {
    const notFound = new OllamaEmbedder("http://o", "nomic-embed-text", (async () =>
      new Response("model not found", { status: 404 })) as typeof fetch);
    await expect(notFound.embed(["x"])).rejects.toThrow(/ollama pull nomic-embed-text/);
    const down = new OllamaEmbedder("http://o", "m", (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch);
    await expect(down.embed(["x"])).rejects.toBeInstanceOf(OllamaError);
  });
});

describe("pdf extraction + ingest", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "rag-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("extracts text from a real PDF", async () => {
    const pages = await extractPdfPages(makePdf(["Refunds are accepted within 30 days."]));
    expect(pages).toHaveLength(1);
    expect(pages[0]).toContain("Refunds are accepted within 30 days.");
  });

  it("ingests a PDF, persists it, and finds it with citations", async () => {
    const file = path.join(dir, "index.json");
    const store = new DocumentStore(file);
    const embed = new FakeEmbedder();
    const doc = await ingestFile(
      { name: "policy.pdf", bytes: makePdf(["Refunds are accepted within 30 days of purchase."]) },
      store,
      embed,
    );
    await ingestFile(
      { name: "shipping.md", bytes: new TextEncoder().encode("Orders ship in two business days.") },
      store,
      embed,
    );
    expect(doc).toMatchObject({ name: "policy.pdf", pages: 1, chunks: 1, embeddingModel: "fake-embed" });

    const reloaded = new DocumentStore(file);
    expect((await reloaded.list()).map((d) => d.name).sort()).toEqual(["policy.pdf", "shipping.md"]);
    const results = await reloaded.search("how many days for refunds", embed, { topK: 2 });
    expect(results[0].chunk.docId).toBe(doc.id);

    const docs = await reloaded.list();
    const { system, sources } = buildContext(results, new Map(docs.map((d) => [d.id, d.name])));
    expect(sources[0]).toMatchObject({ n: 1, name: "policy.pdf", page: 1 });
    expect(system).toContain("[1] policy.pdf, page 1");
  });

  it("re-uploading the same file replaces it instead of duplicating", async () => {
    const store = new DocumentStore(null);
    const bytes = new TextEncoder().encode("same content");
    await ingestFile({ name: "a.txt", bytes }, store, new FakeEmbedder());
    await ingestFile({ name: "a.txt", bytes }, store, new FakeEmbedder());
    expect(await store.list()).toHaveLength(1);
  });

  it("only searches chunks embedded with the query's model", async () => {
    const store = new DocumentStore(null);
    await ingestFile({ name: "a.txt", bytes: new TextEncoder().encode("alpha beta") }, store, new FakeEmbedder("m1"));
    expect(await store.search("alpha", new FakeEmbedder("m2"))).toEqual([]);
  });

  it("rejects unsupported, empty and unreadable files with status codes", async () => {
    const store = new DocumentStore(null);
    const e = new FakeEmbedder();
    await expect(ingestFile({ name: "x.exe", bytes: new Uint8Array([1]) }, store, e)).rejects.toMatchObject({ status: 415 });
    await expect(ingestFile({ name: "empty.txt", bytes: new Uint8Array() }, store, e)).rejects.toMatchObject({ status: 422 });
    await expect(
      ingestFile({ name: "bad.pdf", bytes: new TextEncoder().encode("not a pdf") }, store, e),
    ).rejects.toBeInstanceOf(IngestError);
  });

  it("removes documents", async () => {
    const store = new DocumentStore(null);
    const d = await ingestFile({ name: "a.txt", bytes: new TextEncoder().encode("alpha") }, store, new FakeEmbedder());
    expect(await store.remove(d.id)).toBe(true);
    expect(await store.remove(d.id)).toBe(false);
    expect(await store.list()).toEqual([]);
  });
});

describe("sourcesFromAnnotations", () => {
  it("reads the sources annotation and ignores others", () => {
    const src = { n: 1, docId: "d", name: "a.pdf", page: 2, preview: "x" };
    expect(sourcesFromAnnotations([{ other: 1 }, { sources: [src] }])).toEqual([src]);
    expect(sourcesFromAnnotations(undefined)).toEqual([]);
  });
});
