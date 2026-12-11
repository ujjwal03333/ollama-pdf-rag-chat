"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { FileTextIcon, TrashIcon, UploadIcon } from "@radix-ui/react-icons";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import useChatStore from "@/app/hooks/useChatStore";
import type { DocumentInfo } from "@/lib/rag/store";

export default function DocumentsPanel({ disabled }: { disabled?: boolean }) {
  const [docs, setDocs] = useState<DocumentInfo[]>([]);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const useDocuments = useChatStore((s) => s.useDocuments);
  const setUseDocuments = useChatStore((s) => s.setUseDocuments);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/documents");
      const data = (await res.json()) as { documents?: DocumentInfo[] };
      setDocs(data.documents ?? []);
    } catch {
      // Listing is best-effort; uploads report their own errors.
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function upload(file: File) {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/documents", { method: "POST", body });
      const data = (await res.json()) as { error?: string; document?: DocumentInfo };
      if (!res.ok) throw new Error(data.error ?? `Upload failed (${res.status})`);
      toast.success(`Indexed ${data.document?.name} (${data.document?.chunks} chunks)`);
      setUseDocuments(true);
      await refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove(id: string) {
    await fetch(`/api/documents/${id}`, { method: "DELETE" });
    await refresh();
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="ml-2 gap-2" disabled={disabled} aria-label="Documents">
          <FileTextIcon className="h-4 w-4" />
          <span className="hidden sm:inline">{useDocuments ? `Docs on (${docs.length})` : "Docs"}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] space-y-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={useDocuments}
            onChange={(e) => setUseDocuments(e.target.checked)}
          />
          Answer from my documents (with citations)
        </label>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.txt,.md"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
          }}
        />
        <Button
          className="w-full gap-2"
          variant="secondary"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          <UploadIcon className="h-4 w-4" />
          {uploading ? "Indexing…" : "Upload PDF / TXT / MD"}
        </Button>
        <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">
          {docs.length === 0 && <li className="text-muted-foreground">No documents yet.</li>}
          {docs.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2">
              <span className="truncate" title={d.name}>
                {d.name}{" "}
                <span className="text-xs text-muted-foreground">
                  {d.pages}p · {d.chunks} chunks
                </span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                aria-label={`Remove ${d.name}`}
                onClick={() => void remove(d.id)}
              >
                <TrashIcon className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          Embeddings run locally through Ollama ({"`ollama pull nomic-embed-text`"}). Files stay on
          this machine in <code>.data/</code>.
        </p>
      </PopoverContent>
    </Popover>
  );
}
