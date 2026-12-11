import type { Ranked } from "./search";

// A type alias (not an interface) so it is assignable to the AI SDK's JSONValue.
export type SourceRef = {
  n: number;
  docId: string;
  name: string;
  page: number | null;
  preview: string;
};

export function buildContext(results: Ranked[], names: Map<string, string>): { system: string; sources: SourceRef[] } {
  const sources: SourceRef[] = results.map((r, i) => ({
    n: i + 1,
    docId: r.chunk.docId,
    name: names.get(r.chunk.docId) ?? r.chunk.docId,
    page: r.chunk.page ?? null,
    preview: r.chunk.text.replace(/\s+/g, " ").slice(0, 200),
  }));
  const blocks = results
    .map((r, i) => {
      const s = sources[i];
      return `[${s.n}] ${s.name}${s.page ? `, page ${s.page}` : ""}\n${r.chunk.text}`;
    })
    .join("\n\n");
  const system = `You answer questions about the user's documents.
Use only the numbered sources below. Cite each claim with its number in square brackets, e.g. [1] or [2][3].
If the sources do not contain the answer, say so plainly. Never cite a number that is not listed.

Sources:
${blocks}`;
  return { system, sources };
}
