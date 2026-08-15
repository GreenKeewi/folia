"use client";

import { useState } from "react";
import { createAnonClient } from "@/lib/supabase/client";
import { trustedSiteUrl } from "@/lib/auth/routes";

/**
 * "Continue with Apple" — a secondary path alongside the primary email
 * magic-link flow. Unlike email sign-in, the invite check can't happen
 * before this redirect: Apple only reveals the user's email after they've
 * authenticated, so the invite gate is enforced server-side in
 * /auth/callback once Supabase has a session.
 */
export function AppleSignInButton() {
  const [status, setStatus] = useState<"idle" | "redirecting" | "error">(
    "idle",
  );
  const [message, setMessage] = useState("");

  async function handleClick() {
    setStatus("redirecting");
    setMessage("");

    try {
      const supabase = createAnonClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "apple",
        options: {
          redirectTo: `${trustedSiteUrl()}/auth/callback`,
        },
      });

      if (error) {
        console.error("signInWithOAuth(apple) failed", error);
        setStatus("error");
        setMessage("Couldn't start Sign in with Apple. Please try again.");
      }
      // On success, Supabase redirects the browser to Apple — no further
      // client-side action needed.
    } catch {
      setStatus("error");
      setMessage("Couldn't reach the server. Please try again.");
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        disabled={status === "redirecting"}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-black px-6 text-base font-medium text-white shadow-sm transition hover:bg-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-70"
      >
        <AppleLogo />
        <span>
          {status === "redirecting" ? "Redirecting…" : "Continue with Apple"}
        </span>
      </button>

      {status === "error" && message ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {message}
        </p>
      ) : null}
    </div>
  );
}

function AppleLogo() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 384 512"
      width="18"
      height="18"
      fill="currentColor"
    >
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141 0 184.8 0 273.5c0 26.2 4.8 53.3 14.4 81.2 12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-57.7-90-57.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}
