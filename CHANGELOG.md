# Changelog

Changes on top of upstream `jakobhoeg/nextjs-ollama-llm-ui` at `79c53f4`.

## [0.1.1] - 2026-12-12
### Changed
- Package name is now `ollama-pdf-rag-chat` (lockfile updated).
- Added a CI workflow: lint, typecheck, test and build on Node 20; `.nvmrc` pins Node 20.
- `.example.env` documents the RAG settings, and the README copies it.

## [0.1.0] - 2026-12-12
### Added
- Local document RAG: PDF/TXT/MD upload, per-page chunking, Ollama embeddings (`/api/embed`), an on-disk JSON index, and hybrid cosine + BM25 search with RRF.
- `/api/documents` upload, list and delete endpoints with size and type checks and readable Ollama errors.
- "Answer from my documents" toggle; the chat route adds cited sources and streams them as a message annotation shown under replies.
- 16 Vitest tests (fake embedder, mocked fetch, generated PDF).

### Changed
- `/api/chat` runs on the Node runtime instead of edge so it can read the local index.
- `tsconfig.json` target set to ES2020.
- The upstream README moved to `UPSTREAM_README.md`.
