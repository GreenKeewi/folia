import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const MANAGEMENT_API = "https://mp.speechmatics.com/v1/api_keys?type=rt";
const DEFAULT_RT_URL = "wss://eu.rt.speechmatics.com/v2";

/** Short-lived so a leaked browser token expires quickly. */
const TOKEN_TTL_SECONDS = 60;

/**
 * Mints a temporary Speechmatics realtime JWT. The long-lived API key stays on
 * the server; the browser only ever receives a 60-second scoped token.
 */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const apiKey = process.env.SPEECHMATICS_API_KEY;
  if (!apiKey) {
    // No credentials provisioned yet — the client falls through to Groq.
    return NextResponse.json(
      { error: "Speechmatics is not configured" },
      { status: 503 },
    );
  }

  const response = await fetch(MANAGEMENT_API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ttl: TOKEN_TTL_SECONDS }),
  });

  if (!response.ok) {
    return NextResponse.json(
      { error: "Could not mint a Speechmatics token" },
      { status: response.status === 429 ? 429 : 502 },
    );
  }

  const { key_value: token } = (await response.json()) as { key_value: string };

  return NextResponse.json({
    token,
    url: process.env.SPEECHMATICS_RT_URL ?? DEFAULT_RT_URL,
  });
}
