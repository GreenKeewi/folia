import { createServiceRoleClient } from "@/lib/supabase/server";
import { sendWaitlistConfirmationEmail } from "@/lib/resend";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DUPLICATE_CODES = new Set(["23505"]);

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

  try {
    const supabase = createServiceRoleClient();
    const { error } = await supabase
      .from("waitlist")
      .insert({ email: normalizedEmail });

    if (error) {
      if (DUPLICATE_CODES.has(error.code ?? "")) {
        return Response.json(
          { error: "That email is already on the waitlist." },
          { status: 409 },
        );
      }

      console.error("Waitlist insert failed", error);
      return Response.json(
        { error: "Something went wrong. Please try again." },
        { status: 500 },
      );
    }
  } catch (error) {
    console.error("Waitlist insert threw", error);
    return Response.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }

  try {
    await sendWaitlistConfirmationEmail(normalizedEmail);
  } catch (error) {
    console.error("Waitlist confirmation email failed", error);
  }

  return Response.json({ ok: true, email: normalizedEmail }, { status: 201 });
}
