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
