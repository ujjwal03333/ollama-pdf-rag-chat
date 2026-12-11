export interface Chunk {
  id: string;
  docId: string;
  index: number;
  text: string;
  page?: number;
}

/**
 * Packs paragraphs into chunks of at most `size` characters with `overlap`
 * characters carried forward. Over-long paragraphs are hard-split.
 */
export function chunkText(
  text: string,
  docId: string,
  { size = 900, overlap = 150, page }: { size?: number; overlap?: number; page?: number } = {},
): Chunk[] {
  if (size <= 0 || overlap < 0 || overlap >= size) {
    throw new Error("require size > 0 and 0 <= overlap < size");
  }
  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .flatMap((p) => {
      if (p.length <= size) return [p];
      const out: string[] = [];
      for (let i = 0; i < p.length; i += size - overlap) out.push(p.slice(i, i + size));
      return out;
    });

  const pieces: string[] = [];
  let current = "";
  for (const p of paragraphs) {
    if (current && current.length + p.length + 2 > size) {
      pieces.push(current);
      const tail = overlap ? current.slice(-overlap) : "";
      current = tail ? `${tail}\n\n${p}` : p;
      if (current.length > size) current = p;
    } else {
      current = current ? `${current}\n\n${p}` : p;
    }
  }
  if (current) pieces.push(current);
  return pieces.map((t, index) => ({ id: `${docId}#${index}`, docId, index, text: t, page }));
}

/** Chunks each page separately so every chunk can cite its page number. */
export function chunkPages(pages: string[], docId: string, size = 900, overlap = 150): Chunk[] {
  const chunks: Chunk[] = [];
  pages.forEach((pageText, i) => {
    for (const c of chunkText(pageText, docId, { size, overlap, page: i + 1 })) {
      const index = chunks.length;
      chunks.push({ ...c, id: `${docId}#${index}`, index });
    }
  });
  return chunks;
}
