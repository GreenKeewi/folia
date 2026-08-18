import Link from "next/link";
import type { Metadata } from "next";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Page not found",
  description: "The page you're looking for doesn't exist.",
};

export default function NotFound() {
  return (
    <div className="relative flex flex-1 items-center overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 h-[36rem] bg-[radial-gradient(60%_60%_at_50%_40%,var(--color-sage-100)_0%,transparent_70%)] opacity-80"
      />
      <main className="relative mx-auto w-full max-w-2xl px-6 py-24 text-center">
        <div className="flex justify-center">
          <Logo />
        </div>
        <h1 className="folia-rise mt-10 font-serif text-6xl leading-[1.05] tracking-[-0.02em] text-stone-900 sm:text-7xl">
          Lost the <em className="text-sage-700 italic">thread.</em>
        </h1>
        <p className="folia-rise folia-rise-1 mx-auto mt-6 max-w-md text-lg leading-relaxed text-stone-600">
          Whatever you were looking for isn&rsquo;t on this page &mdash; it may
          have moved, or the link might be off by a letter.
        </p>
        <Link
          href="/"
          className="folia-rise folia-rise-2 mt-10 inline-flex items-center justify-center rounded-full bg-sage-700 px-6 py-3 text-sm font-medium text-white shadow-[0_1px_2px_rgba(28,25,23,0.1),0_8px_20px_-8px_rgba(63,83,59,0.5)] transition-all duration-200 ease-out hover:bg-sage-800 active:scale-[0.98]"
        >
          Back to Folia
        </Link>
      </main>
    </div>
  );
}
