# ollama-pdf-rag-chat

Chat with your own PDFs entirely on your machine. Upload a PDF, TXT or Markdown file and it's split into chunks per page, embedded locally through Ollama, and stored in a small on-disk index. Turn on "Answer from my documents" and replies cite the passages they used as [1], [2], with file name and page shown under each answer.

> **Built on [jakobhoeg/nextjs-ollama-llm-ui](https://github.com/jakobhoeg/nextjs-ollama-llm-ui)** (MIT, © 2024 Jakob Hoeg Mørk). The chat interface, model picker, model pulling, image input and local chat history are upstream work. My additions are listed below and in [CHANGELOG.md](CHANGELOG.md); see [ATTRIBUTION.md](ATTRIBUTION.md). The original README is kept as [UPSTREAM_README.md](UPSTREAM_README.md).

## What I added

| Path | What it does |
|---|---|
| `src/lib/rag/pdf.ts` | PDF text extraction per page with `unpdf` (text layer only) |
| `src/lib/rag/chunk.ts` | Paragraph-packing chunker with overlap; each chunk keeps its page number |
| `src/lib/rag/embeddings.ts` | `OllamaEmbedder` for `/api/embed`, with batching and clear errors for a missing model or unreachable server |
| `src/lib/rag/store.ts` | Local index: chunks and vectors in memory, saved atomically to `.data/rag-index.json`. Hybrid search combines cosine and BM25 with reciprocal rank fusion, and only compares vectors from the same embedding model |
| `src/lib/rag/ingest.ts` | Extract, chunk, embed, store. The document id is a content hash, so re-uploading replaces instead of duplicating |
| `src/app/api/documents/*` | Upload (25 MB max; 415/422/502 errors), list, delete |
| `src/app/api/chat/route.ts` | With `useDocuments`, retrieves the top 4 chunks, adds a citation-only system prompt and streams the sources to the client as a message annotation. The runtime changed from edge to Node so it can read the local index |
| `src/components/chat/documents-panel.tsx`, `message-sources.tsx` | Upload and manage documents, the "use documents" toggle, and the sources list under assistant messages |
| `src/lib/rag/__tests__` | Vitest tests with a fake embedder, mocked `fetch` and a generated PDF; no Ollama needed |

## Run

```bash
ollama pull llama3.2           # or any chat model
ollama pull nomic-embed-text   # embedding model (override with OLLAMA_EMBED_MODEL)
npm install
cp .example.env .env            # set OLLAMA_URL if Ollama is not on localhost:11434
npm run dev                    # http://localhost:3000, then click "Docs"
npm test                       # vitest, offline
npm run typecheck && npm run lint && npm run build
```

Settings: `OLLAMA_URL`, `OLLAMA_EMBED_MODEL` (default `nomic-embed-text`) and `RAG_DATA_DIR` (default `./.data`).

## Limits

- Scanned PDFs have no text layer and are rejected with a message. There's no OCR.
- Brute-force search over an in-process JSON index is fine for a personal library (thousands of chunks), not for large corpora.
- The chat route with documents was tested only through its parts (retrieval, prompt, annotations). The live stream with a real Ollama model wasn't run in the environment where this was built.
- Citations are requested in the prompt; small local models don't always follow that instruction.
- The index is shared by all chats on the server; there are no per-user collections.

## License

MIT, same as upstream; the upstream copyright notice is kept in [LICENSE](LICENSE).
