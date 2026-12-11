import { OllamaEmbedder } from "./embeddings";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function ollamaUrl(): string {
  return process.env.OLLAMA_URL ?? "http://127.0.0.1:11434";
}

export function getEmbedder() {
  return new OllamaEmbedder(ollamaUrl(), process.env.OLLAMA_EMBED_MODEL ?? "nomic-embed-text");
}
