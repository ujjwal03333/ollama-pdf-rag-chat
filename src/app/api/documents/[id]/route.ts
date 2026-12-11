import { NextResponse } from "next/server";
import { getStore } from "@/lib/rag/store";

export const runtime = "nodejs";

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const removed = await getStore().remove(params.id);
  return removed
    ? new NextResponse(null, { status: 204 })
    : NextResponse.json({ error: "Not found." }, { status: 404 });
}
