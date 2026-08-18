import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { POST_LOGIN_PATH, SIGN_IN_PATH, trustedSiteUrl } from "@/lib/auth/routes";
import type { EmailOtpType } from "@supabase/supabase-js";

function errorRedirect(reason: string) {
  return NextResponse.redirect(
    `${trustedSiteUrl()}${SIGN_IN_PATH}?error=${encodeURIComponent(reason)}`,
  );
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  // Supabase's hosted /verify endpoint rejects an expired or already-used
  // link itself, before ever reaching this route, and redirects here with
  // `error`/`error_code`/`error_description` instead of a `code` or
  // `token_hash`. Without this check that case fell through to the generic
  // "invalid or incomplete" message below, leaving the user without a clear
  // way back into the app.
  const supabaseError = searchParams.get("error");
  if (supabaseError) {
    const errorCode = searchParams.get("error_code");
    const errorDescription = searchParams.get("error_description");
    if (errorCode === "otp_expired") {
      return errorRedirect("That sign-in link has expired. Request a new one.");
    }
    return errorRedirect(
      errorDescription ?? "That sign-in link is invalid or incomplete.",
    );
  }

  if (!code && !tokenHash) {
    return errorRedirect("That sign-in link is invalid or incomplete.");
  }

  try {
    const supabase = await createServerSupabaseClient();

    // Magic links land here either as a PKCE `code` or, when the link is issued
    // server-side, as a `token_hash` to verify.
    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({
          token_hash: tokenHash!,
          type: type ?? "email",
        });

    if (error) {
      console.error("Auth callback failed", error);
      return errorRedirect("That sign-in link has expired. Request a new one.");
    }
  } catch (error) {
    console.error("Auth callback threw", error);
    return errorRedirect("Something went wrong. Please try again.");
  }

  return NextResponse.redirect(`${trustedSiteUrl()}${POST_LOGIN_PATH}`);
}
