export interface Embedder {
  model: string;
  embed(texts: string[]): Promise<number[][]>;
}

export class OllamaError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "OllamaError";
  }
}

/**
 * Local embeddings via Ollama's /api/embed (batching supported).
 * Default model nomic-embed-text: `ollama pull nomic-embed-text`.
 */
export class OllamaEmbedder implements Embedder {
  constructor(
    private readonly baseUrl: string,
    readonly model = "nomic-embed-text",
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly batchSize = 32,
  ) {}

  async embed(texts: string[]): Promise<number[][]> {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += this.batchSize) {
      const batch = texts.slice(i, i + this.batchSize);
      let res: Response;
      try {
        res = await this.fetchImpl(`${this.baseUrl.replace(/\/$/, "")}/api/embed`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: this.model, input: batch }),
        });
      } catch (err) {
        throw new OllamaError(`Cannot reach Ollama at ${this.baseUrl}: ${(err as Error).message}`);
      }
      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        throw new OllamaError(
          res.status === 404
            ? `Embedding model "${this.model}" not found. Run: ollama pull ${this.model}`
            : `Ollama embed failed (${res.status}): ${detail.slice(0, 200)}`,
          res.status,
        );
      }
      const data = (await res.json()) as { embeddings?: number[][] };
      if (!data.embeddings || data.embeddings.length !== batch.length) {
        throw new OllamaError("Ollama returned the wrong number of embeddings");
      }
      out.push(...data.embeddings);
    }
    return out;
  }
}
