"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { POST_LOGIN_PATH, SIGN_IN_PATH } from "@/lib/auth/routes";

const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";

/**
 * Supabase's hosted /verify endpoint falls back to the project's Site URL
 * (landing here) instead of the app's emailRedirectTo (/auth/callback)
 * whenever that redirect isn't on the Supabase project's Redirect URLs
 * allowlist, dropping the session in a URL fragment (#access_token=...)
 * that a server route can never see. supabase-js's browser client parses
 * and persists that fragment on init, so once it's initialized the session
 * already exists — this just needs to notice and get the user off the
 * landing page.
 */
export function AuthHashRedirect() {
  const router = useRouter();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    if (!window.location.hash.includes("access_token")) return;

    async function run() {
      try {
        const supabase = createBrowserSupabaseClient();
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session) throw error ?? new Error("No session found in URL.");
      } catch (err) {
        console.error("Auth hash redirect failed", err);
        router.replace(
          `${SIGN_IN_PATH}?error=${encodeURIComponent(GENERIC_ERROR_MESSAGE)}`,
        );
        return;
      }

      router.replace(POST_LOGIN_PATH);
    }

    run();
  }, [router]);

  return null;
}
