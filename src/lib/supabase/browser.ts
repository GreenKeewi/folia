import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser-side Supabase client for flows that must run client-side, e.g.
 * starting the OAuth/passkey redirect via `signInWithOAuth`.
 *
 * Uses `@supabase/ssr`'s `createBrowserClient` so the PKCE code verifier is
 * stored in cookies under the same names `createServerClient` reads — the
 * existing `/auth/callback` route handler can then complete the code
 * exchange server-side with no new callback plumbing.
 *
 * Like the other clients, this throws when Supabase env vars are missing
 * (local/CI environments) — callers catch and degrade gracefully.
 */
export function createSignInClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  }

  return createBrowserClient(url, anonKey);
}

