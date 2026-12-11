import { NextResponse } from "next/server";
import { getEmbedder, MAX_UPLOAD_BYTES } from "@/lib/rag/config";
import { OllamaError } from "@/lib/rag/embeddings";
import { IngestError, ingestFile } from "@/lib/rag/ingest";
import { getStore } from "@/lib/rag/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ documents: await getStore().list() });
}

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file field." }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "File is larger than 25 MB." }, { status: 413 });
  }
  try {
    const doc = await ingestFile(
      { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
      getStore(),
      getEmbedder(),
    );
    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (err) {
    if (err instanceof IngestError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof OllamaError) {
      return NextResponse.json({ error: err.message }, { status: 502 });
    }
    console.error("ingest failed", err);
    return NextResponse.json({ error: "Ingest failed." }, { status: 500 });
  }
}
