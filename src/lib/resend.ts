import { Resend } from "resend";

export function createResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    throw new Error("Missing RESEND_API_KEY");
  }

  return new Resend(apiKey);
}

export async function sendWaitlistConfirmationEmail(email: string) {
  const from = process.env.RESEND_FROM_EMAIL;

  if (!from) {
    throw new Error("Missing RESEND_FROM_EMAIL");
  }

  const resend = createResendClient();

  const { error } = await resend.emails.send({
    from,
    to: email,
    subject: "You're on the Folia waitlist",
    text: [
      "Thanks for joining the Folia waitlist.",
      "",
      "Folia turns what you say into notes worth keeping. We're letting people in a few at a time — you'll get an email from us the moment your spot opens up.",
      "",
      "— The Folia team",
    ].join("\n"),
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function sendInviteEmail(email: string, signInUrl: string) {
  const from = process.env.RESEND_FROM_EMAIL;

  if (!from) {
    throw new Error("Missing RESEND_FROM_EMAIL");
  }

  const resend = createResendClient();

  const { error } = await resend.emails.send({
    from,
    to: email,
    subject: "You're in — sign in to Folia",
    text: [
      "Your spot on Folia just opened up.",
      "",
      `Sign in here: ${signInUrl}`,
      "",
      "This link is single-use and expires shortly.",
      "",
      "— The Folia team",
    ].join("\n"),
  });

  if (error) {
    throw new Error(error.message);
  }
}
