import { createOllama } from 'ollama-ai-provider';
import { streamText, convertToCoreMessages, UserContent, createDataStreamResponse } from 'ai';
import { getEmbedder, ollamaUrl } from '@/lib/rag/config';
import { getStore } from '@/lib/rag/store';
import { buildContext } from '@/lib/rag/prompt';

// Node runtime (was edge) so the chat route shares the local document index with uploads.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  // Destructure request data
  const { messages, selectedModel, data, useDocuments } = await req.json();

  const initialMessages = messages.slice(0, -1);
  const currentMessage = messages[messages.length - 1];

  const ollama = createOllama({ baseURL: ollamaUrl() + "/api" });

  // Build message content array directly
  const messageContent: UserContent = [{ type: 'text', text: currentMessage.content }];

  // Add images if they exist
  data?.images?.forEach((imageUrl: string) => {
    const image = new URL(imageUrl);
    messageContent.push({ type: 'image', image });
  });

  const coreMessages = [
    ...convertToCoreMessages(initialMessages),
    { role: 'user' as const, content: messageContent },
  ];

  if (!useDocuments) {
    const result = await streamText({ model: ollama(selectedModel), messages: coreMessages });
    return result.toDataStreamResponse();
  }

  // Retrieval: hybrid search over uploaded documents, then answer with [n] citations.
  const store = getStore();
  const docs = await store.list();
  let results;
  try {
    results = await store.search(currentMessage.content, getEmbedder(), { topK: 4 });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
  const { system, sources } = buildContext(results, new Map(docs.map((d) => [d.id, d.name])));

  return createDataStreamResponse({
    execute: async (stream) => {
      stream.writeMessageAnnotation({ sources });
      const result = streamText({
        model: ollama(selectedModel),
        system: results.length
          ? system
          : "No matching passages were found in the user's documents. Say so, then answer only if you are confident, and make clear it is not from their documents.",
        messages: coreMessages,
      });
      result.mergeIntoDataStream(stream);
    },
    onError: (error) => (error instanceof Error ? error.message : "Stream failed"),
  });
}
