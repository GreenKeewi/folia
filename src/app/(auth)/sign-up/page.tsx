import type { Metadata } from "next";
import { SignInForm } from "@/components/sign-in-form";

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
    <main className="flex min-h-dvh items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm">
        <span className="font-serif text-2xl text-sage-900">Folia</span>
        <h1 className="mt-6 font-serif text-3xl text-stone-900">
          Confirm your invite
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-stone-600">
          Enter the email address your invite was sent to and we&rsquo;ll send
          you a sign-in link.
        </p>
        <div className="mt-8">
          <SignInForm initialError={error} />
        </div>
      </div>
    </main>
  );
}
