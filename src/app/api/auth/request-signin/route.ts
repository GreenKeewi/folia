import { createServiceRoleClient } from "@/lib/supabase/server";
import { trustedSiteUrl } from "@/lib/auth/routes";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const NOT_INVITED_MESSAGE =
  "That email doesn't have an invite yet. Join the waitlist and we'll be in touch.";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const email =
    typeof body === "object" && body !== null && "email" in body
      ? (body as { email: unknown }).email
      : undefined;

  if (typeof email !== "string" || !EMAIL_PATTERN.test(email.trim())) {
    return Response.json(
      { error: "Please enter a valid email address." },
      { status: 400 },
    );
  }

  const normalizedEmail = email.trim().toLowerCase();

  let supabase;
  try {
    supabase = createServiceRoleClient();
  } catch (error) {
    console.error("Sign-in client creation failed", error);
    return Response.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }

  const { data: invite, error: lookupError } = await supabase
    .from("waitlist")
    .select("status")
    .eq("email", normalizedEmail)
    .maybeSingle();

  if (lookupError) {
    console.error("Waitlist lookup failed", lookupError);
    return Response.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }

  // Only invited emails may create an account.
  if (!invite || (invite.status !== "invited" && invite.status !== "active")) {
    return Response.json({ error: NOT_INVITED_MESSAGE }, { status: 403 });
  }

  let emailRedirectTo: string;
  try {
    emailRedirectTo = `${trustedSiteUrl()}/auth/callback`;
  } catch (error) {
    console.error("Sign-in redirect URL resolution failed", error);
    return Response.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }

  const { error: signInError } = await supabase.auth.signInWithOtp({
    email: normalizedEmail,
    options: {
      shouldCreateUser: true,
      emailRedirectTo,
    },
  });

  if (signInError) {
    console.error("signInWithOtp failed", signInError);
    return Response.json(
      { error: "Couldn't send your sign-in link. Please try again." },
      { status: 502 },
    );
  }

  return Response.json({ ok: true, email: normalizedEmail }, { status: 200 });
}
