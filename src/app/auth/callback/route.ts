import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  createServiceRoleClient,
} from "@/lib/supabase/server";
import { POST_LOGIN_PATH, SIGN_IN_PATH, trustedSiteUrl } from "@/lib/auth/routes";
import { isEmailInvited, NOT_INVITED_MESSAGE } from "@/lib/auth/invite";
import type { EmailOtpType, SupabaseClient } from "@supabase/supabase-js";

function errorRedirect(reason: string) {
  return NextResponse.redirect(
    `${trustedSiteUrl()}${SIGN_IN_PATH}?error=${encodeURIComponent(reason)}`,
  );
}

/**
 * Confirms the just-authenticated user's email is invited. This runs AFTER
 * Supabase has already established a session, which is unavoidable for OAuth
 * providers like Apple: the user authenticates with Apple first, and we only
 * learn their email once Apple redirects back here — there's no "check
 * invite before initiating" step the way there is for magic links. If the
 * email isn't invited, the session is torn down immediately so an
 * uninvited user never retains access.
 */
async function enforceInviteGate(
  supabase: SupabaseClient,
  email: string | null | undefined,
) {
  if (!email) {
    await supabase.auth.signOut();
    return errorRedirect(NOT_INVITED_MESSAGE);
  }

  let invited: boolean;
  let lookupError: unknown;
  try {
    const serviceRoleClient = createServiceRoleClient();
    ({ invited, error: lookupError } = await isEmailInvited(
      serviceRoleClient,
      email,
    ));
  } catch (error) {
    console.error("Invite check client creation failed", error);
    await supabase.auth.signOut();
    return errorRedirect("Something went wrong. Please try again.");
  }

  if (lookupError) {
    console.error("Post-auth waitlist lookup failed", lookupError);
    await supabase.auth.signOut();
    return errorRedirect("Something went wrong. Please try again.");
  }

  if (!invited) {
    await supabase.auth.signOut();
    return errorRedirect(NOT_INVITED_MESSAGE);
  }

  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  if (!code && !tokenHash) {
    return errorRedirect("That sign-in link is invalid or incomplete.");
  }

  let supabase: SupabaseClient;
  try {
    supabase = await createServerSupabaseClient();

    // Magic links and OAuth providers (e.g. Apple) both land here as a PKCE
    // `code`; magic links issued server-side instead arrive as a
    // `token_hash` to verify.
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

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const gateResponse = await enforceInviteGate(supabase, user?.email);
  if (gateResponse) {
    return gateResponse;
  }

  return NextResponse.redirect(`${trustedSiteUrl()}${POST_LOGIN_PATH}`);
}
