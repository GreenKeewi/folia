import type { SupabaseClient } from "@supabase/supabase-js";

export const NOT_INVITED_MESSAGE =
  "That email doesn't have an invite yet. Join the waitlist and we'll be in touch.";

/**
 * Checks the `waitlist` table for an invited/active row for the given email.
 * Shared by the magic-link request route (checked BEFORE sending a link) and
 * the OAuth callback (checked AFTER Supabase already created a session,
 * since providers like Apple only reveal the user's email post-auth).
 */
export async function isEmailInvited(
  supabase: SupabaseClient,
  email: string,
): Promise<{ invited: boolean; error: unknown }> {
  const normalizedEmail = email.trim().toLowerCase();

  const { data: invite, error } = await supabase
    .from("waitlist")
    .select("status")
    .eq("email", normalizedEmail)
    .maybeSingle();

  if (error) {
    return { invited: false, error };
  }

  const invited =
    !!invite && (invite.status === "invited" || invite.status === "active");

  return { invited, error: null };
}
