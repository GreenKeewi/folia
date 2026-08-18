"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";

const NAV = [
  { href: "/notes", label: "Notes" },
  { href: "/record", label: "Record" },
] as const;

/**
 * The one shared header for every signed-in surface. Same logo target,
 * same nav, same sign-out — wayfinding stops depending on which page
 * you landed on.
 */
export function AppHeader() {
  const pathname = usePathname();

  return (
    <header className="flex items-center justify-between gap-3">
      <Logo href="/notes" />

      <nav
        aria-label="Primary"
        className="flex items-center gap-1 rounded-full border border-border-default bg-canvas-raised p-1 shadow-sm"
      >
        {NAV.map(({ href, label }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-600 ${
                active
                  ? "bg-sage-700 text-white shadow-[0_1px_2px_rgba(28,25,23,0.15)]"
                  : "text-stone-500 hover:bg-sage-50 hover:text-sage-800"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      <form action="/auth/signout" method="post">
        <button
          type="submit"
          className="rounded-full text-xs font-medium text-stone-400 transition-colors duration-200 ease-out hover:text-sage-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-600 sm:text-sm"
        >
          Sign out
        </button>
      </form>
    </header>
  );
}
