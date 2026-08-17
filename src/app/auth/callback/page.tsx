"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { POST_LOGIN_PATH, SIGN_IN_PATH } from "@/lib/auth/routes";
import type { EmailOtpType } from "@supabase/supabase-js";

const INVALID_LINK_MESSAGE = "That sign-in link is invalid or incomplete.";
const EXPIRED_LINK_MESSAGE = "That sign-in link has expired. Request a new one.";
const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";

function CallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    // Effects run twice under React StrictMode in dev; the exchange/verify
    // calls below are one-shot (a token_hash or code can only be consumed
    // once), so guard against a duplicate run stealing the first attempt.
    if (ran.current) return;
    ran.current = true;

    function fail(message: string) {
      setError(message);
      router.replace(`${SIGN_IN_PATH}?error=${encodeURIComponent(message)}`);
    }

    async function run() {
      let supabase;
      try {
        supabase = createBrowserSupabaseClient();
      } catch (err) {
        console.error("Auth callback client creation failed", err);
        fail(GENERIC_ERROR_MESSAGE);
        return;
      }

      const code = searchParams.get("code");
      const tokenHash = searchParams.get("token_hash");
      const type = searchParams.get("type") as EmailOtpType | null;
      // Supabase's default (unmodifiable on free-tier) email templates link
      // to its hosted /verify endpoint, which redirects back here with the
      // session in the URL fragment (#access_token=...) rather than a query
      // param — a server route never sees it, since fragments aren't sent
      // over HTTP. Only a browser can read it, which is why this is a
      // client page rather than a route handler.
      const hasHashTokens = window.location.hash.includes("access_token");

      try {
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (tokenHash) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: type ?? "email",
          });
          if (error) throw error;
        } else if (hasHashTokens) {
          // The client parses and stores the session from the URL hash
          // during initialization; by the time getSession() resolves that
          // has already completed.
          const { data, error } = await supabase.auth.getSession();
          if (error) throw error;
          if (!data.session) throw new Error("No session found in URL.");
        } else {
          fail(INVALID_LINK_MESSAGE);
          return;
        }
      } catch (err) {
        console.error("Auth callback failed", err);
        fail(EXPIRED_LINK_MESSAGE);
        return;
      }

      router.replace(POST_LOGIN_PATH);
    }

    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-16">
      <p className="text-sm text-stone-600" role={error ? "alert" : "status"}>
        {error ?? "Signing you in…"}
      </p>
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={null}>
      <CallbackHandler />
    </Suspense>
  );
}
