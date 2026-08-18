import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "@/components/sign-in-form";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Sign in — Folia",
  robots: { index: false, follow: false },
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 py-16">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 h-[36rem] bg-[radial-gradient(60%_60%_at_50%_40%,var(--color-sage-100)_0%,transparent_70%)] opacity-70"
      />
      <div className="relative w-full max-w-sm">
        <div className="flex justify-center">
          <Logo />
        </div>
        <h1 className="folia-rise mt-10 text-center font-serif text-3xl tracking-[-0.01em] text-stone-900">
          Confirm your invite
        </h1>
        <p className="folia-rise folia-rise-1 mt-3 text-center text-sm leading-relaxed text-stone-600">
          Enter the email address your invite was sent to and we&rsquo;ll send
          you a sign-in link.
        </p>
        <div className="folia-rise folia-rise-2 mt-8">
          {/* Hidden until the custom:pocket-id provider is configured in
              Supabase and NEXT_PUBLIC_PASSKEY_LOGIN is set on the deploy —
              flips the sign-in page from "email only" to "passkey + email
              fallback" without any further code change. */}
          <SignInForm
            initialError={error}
            showPasskey={process.env.NEXT_PUBLIC_PASSKEY_LOGIN === "true"}
          />
        </div>
        <p className="folia-rise folia-rise-3 mt-8 text-center text-sm text-stone-500">
          <Link
            href="/"
            className="rounded-full font-medium text-sage-700 underline-offset-4 transition-colors duration-200 ease-out hover:text-sage-900 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sage-600"
          >
            ← Back to Folia
          </Link>
        </p>
      </div>
    </main>
  );
}
