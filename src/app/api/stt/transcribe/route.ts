import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const GROQ_TRANSCRIPTIONS_URL =
  "https://api.groq.com/openai/v1/audio/transcriptions";
const DEFAULT_MODEL = "whisper-large-v3-turbo";

/**
 * Proxies an audio chunk to Groq's transcription endpoint.
 *
 * The free and paid tiers are the same API behind different keys, so the client
 * names a tier and the server picks the matching credential. Status codes are
 * passed through unchanged — the client's fallback chain reads 429 as
 * rate-limited and advances to the next provider.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: "Missing audio chunk" }, { status: 400 });
  }

  const tier = form.get("tier") === "paid" ? "paid" : "free";
  const apiKey =
    tier === "paid"
      ? process.env.GROQ_PAID_API_KEY ?? process.env.GROQ_API_KEY
      : process.env.GROQ_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: `Groq ${tier} tier is not configured` },
      { status: 503 },
    );
  }

  const upstream = new FormData();
  upstream.append("file", file, "chunk.webm");
  upstream.append("model", asString(form.get("model")) ?? DEFAULT_MODEL);
  upstream.append("response_format", "json");
  const language = asString(form.get("language"));
  if (language) upstream.append("language", language);

  const response = await fetch(GROQ_TRANSCRIPTIONS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: upstream,
  });

  if (!response.ok) {
    return NextResponse.json(
      { error: "Transcription failed" },
      { status: response.status },
    );
  }

  const { text } = (await response.json()) as { text?: string };
  return NextResponse.json({ text: text ?? "" });
}

function asString(value: FormDataEntryValue | null): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}
