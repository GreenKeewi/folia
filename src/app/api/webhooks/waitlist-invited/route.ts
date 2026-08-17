import { timingSafeEqual } from "crypto";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { trustedSiteUrl } from "@/lib/auth/routes";
import { sendInviteEmail } from "@/lib/resend";

/**
 * Fired by a Postgres trigger (see supabase/migrations) whenever a
 * waitlist row's status transitions to "invited" — including edits made
 * directly in the Supabase dashboard, not just through this app. Sends the
 * sign-in link ourselves via generateLink + Resend rather than
 * signInWithOtp, because Supabase's own mailer can't be triggered from SQL
 * and its default template is unmodifiable on the free tier anyway (see
 * the auth callback page for why that matters).
 */

function verifySecret(header: string | null): boolean {
  const expected = process.env.WAITLIST_INVITE_WEBHOOK_SECRET;
  if (!expected || !header) return false;

  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;

  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!verifySecret(request.headers.get("x-webhook-secret"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const record =
    typeof body === "object" && body !== null && "record" in body
      ? (body as { record: unknown }).record
      : undefined;

  const id =
    typeof record === "object" && record !== null && "id" in record
      ? (record as { id: unknown }).id
      : undefined;

  if (typeof id !== "string") {
    return Response.json({ error: "Missing record.id." }, { status: 400 });
  }

  const supabase = createServiceRoleClient();

  // Atomically claim this row so a duplicate/retried webhook delivery can't
  // send the invite twice.
  const { data: claimed, error: claimError } = await supabase
    .from("waitlist")
    .update({ invite_email_sent_at: new Date().toISOString() })
    .eq("id", id)
    .is("invite_email_sent_at", null)
    .select("email")
    .maybeSingle();

  if (claimError) {
    console.error("Failed to claim waitlist row for invite email", claimError);
    return Response.json({ ok: false }, { status: 500 });
  }

  if (!claimed) {
    // Already sent, or the row no longer qualifies — nothing to do.
    return Response.json({ ok: true, skipped: true });
  }

  try {
    const { data: link, error: linkError } =
      await supabase.auth.admin.generateLink({
        type: "magiclink",
        email: claimed.email,
        options: { redirectTo: `${trustedSiteUrl()}/auth/callback` },
      });

    if (linkError || !link?.properties?.hashed_token) {
      throw linkError ?? new Error("generateLink returned no hashed_token");
    }

    const signInUrl = `${trustedSiteUrl()}/auth/callback?token_hash=${link.properties.hashed_token}&type=${link.properties.verification_type ?? "magiclink"}`;

    await sendInviteEmail(claimed.email, signInUrl);
  } catch (error) {
    console.error("Failed to send waitlist invite email", error);
    return Response.json({ ok: false }, { status: 502 });
  }

  return Response.json({ ok: true });
}
