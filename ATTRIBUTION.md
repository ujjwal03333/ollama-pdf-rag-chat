# Attribution

This repository adapts **jakobhoeg/nextjs-ollama-llm-ui**.

- Upstream: https://github.com/jakobhoeg/nextjs-ollama-llm-ui
- License: MIT, Copyright (c) 2024 Jakob Hoeg Mørk (see `LICENSE`, unchanged)
- Base commit: `79c53f4` ("Merge pull request #121 from pierreVinet/fix/code-block-theme-system", 2025-06-05). The full upstream history is preserved.

## Upstream work (not mine)
Everything at the base commit: the chat UI and components, sidebar and local chat history, model selection and pulling, image attachments, speech input, theming and the original `/api/chat`, `/api/tags` and `/api/model` routes.

## My changes (Ujjwal Singh, @ujjwal03333)
All commits after `79c53f4`:
- New: `src/lib/rag/*`, `src/app/api/documents/*`, `src/components/chat/documents-panel.tsx`, `src/components/chat/message-sources.tsx`, `vitest.config.mts`, tests
- Modified: `src/app/api/chat/route.ts` (document retrieval branch, Node runtime), `src/app/hooks/useChatStore.ts` (`useDocuments` flag), `src/components/chat/chat.tsx`, `chat-topbar.tsx`, `chat-message.tsx` (wiring), `tsconfig.json` (target ES2020), `package.json` (`unpdf`, `vitest`, scripts), `.gitignore` (`.data/`)
- Docs: new `README.md`, `ATTRIBUTION.md`, `CHANGELOG.md`; the upstream README moved unedited to `UPSTREAM_README.md`

Work on these changes was done with help from an AI coding assistant. I reviewed it, and the tests run without network access.
