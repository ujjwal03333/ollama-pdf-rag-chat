import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FakeEmbedder } from "./helpers";

vi.mock("@/lib/rag/config", async (orig) => ({
  ...(await orig<typeof import("@/lib/rag/config")>()),
  getEmbedder: () => new FakeEmbedder(),
}));

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "rag-route-"));
  process.env.RAG_DATA_DIR = dir;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

function upload(name: string, body: string) {
  const form = new FormData();
  form.append("file", new File([body], name));
  return new Request("http://localhost/api/documents", { method: "POST", body: form });
}

describe("/api/documents", () => {
  it("uploads, lists and deletes a document", async () => {
    const { GET, POST } = await import("@/app/api/documents/route");
    const { DELETE } = await import("@/app/api/documents/[id]/route");

    const res = await POST(upload("notes.md", "# Notes\n\nRotate keys monthly."));
    expect(res.status).toBe(201);
    const { document } = await res.json();
    expect(document.chunks).toBe(1);

    expect((await (await GET()).json()).documents).toHaveLength(1);
    expect((await DELETE(new Request("http://x"), { params: { id: document.id } })).status).toBe(204);
    expect((await DELETE(new Request("http://x"), { params: { id: document.id } })).status).toBe(404);
  });

  it("returns 415 for unsupported types and 400 without a file", async () => {
    const { POST } = await import("@/app/api/documents/route");
    expect((await POST(upload("x.exe", "MZ"))).status).toBe(415);
    const empty = new Request("http://localhost/api/documents", { method: "POST", body: new FormData() });
    expect((await POST(empty)).status).toBe(400);
  });
});
