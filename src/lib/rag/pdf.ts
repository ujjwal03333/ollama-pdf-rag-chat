import { extractText, getDocumentProxy } from "unpdf";

/** Text of each PDF page (text layer only; scanned PDFs need OCR first). */
export async function extractPdfPages(data: Uint8Array): Promise<string[]> {
  const pdf = await getDocumentProxy(data);
  const { text } = await extractText(pdf, { mergePages: false });
  return Array.isArray(text) ? text : [text];
}
