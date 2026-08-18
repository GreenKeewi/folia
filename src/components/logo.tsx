import Link from "next/link";
import { IconLeaf } from "@/components/icons";

export function Logo({
  href = "/",
  iconOnly = false,
}: {
  href?: string;
  /** Render just the mark, no wordmark — for collapsed/compact contexts. */
  iconOnly?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label="Folia"
      className="group inline-flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sage-600"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-sage-700 text-sage-50 shadow-[0_2px_8px_-2px_rgba(63,83,59,0.4)] transition group-hover:rotate-6 duration-300 ease-out">
        <IconLeaf className="h-4.5 w-4.5" />
      </span>
      {!iconOnly && (
        <span className="font-serif text-2xl leading-none text-sage-900">
          Folia
        </span>
      )}
    </Link>
  );
}
