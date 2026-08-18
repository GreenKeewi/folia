"use client";

import { useState, type MouseEvent } from "react";
import { IconFingerprint } from "@/components/icons";
import { createSignInClient } from "@/lib/supabase/browser";

/**
 * Starts the OIDC passkey flow through Supabase Auth against the custom
 * `custom:pocket-id` provider (Pocket ID at id.iso-nord.ca). Supabase
 * remains the session/RLS layer; this only kicks off the redirect. The
 * existing `/auth/callback` route handler completes the PKCE code exchange
 * on the way back, so email OTP stays a working fallback.
 */
export function PasskeyButton() {
  const [isRedirecting, setIsRedirecting] = useState(false);

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsRedirecting(true);

    try {
      const supabase = createSignInClient();
      supabase.auth
        .signInWithOAuth({
          provider: "custom:pocket-id",
          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
          },
        })
        .then((res) => {
          // signInWithOAuth RESOLVES (not rejects) with { error } when the
          // provider setup fails — an unhandled resolve leaves the button
          // stuck on "Redirecting…" with no visible failure.
          if (res.error) setIsRedirecting(false);
        })
        .catch(() => {
          // Network/transport failure or client misconfiguration — reset so
          // the email form above stays a working fallback.
          setIsRedirecting(false);
        });
    } catch {
      // Env missing (local/CI) or the redirect failed to start — fall back
      // to a recoverable state; the email form above still works.
      setIsRedirecting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isRedirecting}
      className="flex h-12 w-full items-center justify-center rounded-xl border border-stone-300/80 bg-white/80 px-6 text-base font-medium text-stone-900 shadow-sm transition-[border-color,box-shadow,transform] duration-200 ease-out hover:border-sage-500 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
    >
      {isRedirecting ? "Redirecting…" : (
        <>
          <IconFingerprint className="mr-2 h-4 w-4 shrink-0 text-sage-700" />
          Sign in with passkey
        </>
      )}
    </button>
  );
}
