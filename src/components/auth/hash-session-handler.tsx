"use client";

import { useEffect } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { POST_LOGIN_PATH } from "@/lib/auth/routes";

/**
 * Supabase's default magic-link email template redirects through its own
 * /auth/v1/verify endpoint, which hands the session back as an
 * #access_token=...&refresh_token=... URL hash rather than a server-visible
 * query param. Fragments never reach the server, so this client-only
 * handler picks them up, persists the session via the cookie-backed browser
 * client, and hands off to the server for the redirect.
 */
export function HashSessionHandler() {
  useEffect(() => {
    if (!window.location.hash.includes("access_token")) return;

    const params = new URLSearchParams(window.location.hash.slice(1));
    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (!access_token || !refresh_token) return;

    const supabase = createBrowserSupabaseClient();
    supabase.auth.setSession({ access_token, refresh_token }).then(({ error }) => {
      if (error) {
        console.error("Failed to establish session from magic link", error);
        return;
      }
      window.location.replace(POST_LOGIN_PATH);
    });
  }, []);

  return null;
}
