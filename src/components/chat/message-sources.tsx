import type { JSONValue } from "ai";
import type { SourceRef } from "@/lib/rag/prompt";

/** Pulls the `sources` annotation the chat route writes when documents are used. */
export function sourcesFromAnnotations(annotations: JSONValue[] | undefined): SourceRef[] {
  for (const a of annotations ?? []) {
    if (a && typeof a === "object" && !Array.isArray(a) && Array.isArray(a.sources)) {
      return a.sources as unknown as SourceRef[];
    }
  }
  return [];
}

export default function MessageSources({ annotations }: { annotations?: JSONValue[] }) {
  const sources = sourcesFromAnnotations(annotations);
  if (!sources.length) return null;
  return (
    <details className="mt-2 text-xs text-muted-foreground">
      <summary className="cursor-pointer hover:text-foreground">
        Sources ({sources.length})
      </summary>
      <ol className="mt-1 space-y-1">
        {sources.map((s) => (
          <li key={`${s.docId}-${s.n}`}>
            <span className="font-medium">[{s.n}]</span> {s.name}
            {s.page ? `, p. ${s.page}` : ""}: <span className="opacity-80">{s.preview}…</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
