/**
 * Folia's icon set — one family, one stroke weight (1.5px, round caps),
 * drawn on a 16×16 grid. `currentColor` so icons inherit text color.
 */
export function IconLeaf({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M13.5 2.5c.6 6.2-3.4 10.3-9 9.7C3.9 6.6 7.4 2.5 13.5 2.5Z" />
      <path d="M4.5 12.2c1.6-3.6 4-6.2 7-7.7" />
    </svg>
  );
}

export function IconMic({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" />
      <path d="M3 8a5 5 0 0 0 10 0" />
      <path d="M8 13v2M6 15h4" />
    </svg>
  );
}

export function IconWave({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden
      className={className}
    >
      <path d="M1.5 8h1M5 4.75v6.5M8 2v12M11 4.75v6.5M13.5 8h1" />
    </svg>
  );
}

export function IconNote({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M4 2.5A1.5 1.5 0 0 1 5.5 1h4.4L13.5 4.6v8.9a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 13.5v-11Z" />
      <path d="M9.7 1.3v3.4h3.5" />
      <path d="M6.5 8.5h4M6.5 11h2.5" />
    </svg>
  );
}

export function IconArrowRight({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M2.5 8h11M9.5 4l4 4-4 4" />
    </svg>
  );
}

export function IconArrowLeft({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M13.5 8h-11M6.5 4l-4 4 4 4" />
    </svg>
  );
}

export function IconPlus({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden
      className={className}
    >
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function IconSearch({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden
      className={className}
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.6 10.6 14 14" />
    </svg>
  );
}

export function IconX({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden
      className={className}
    >
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

export function IconCheck({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="m3 8.5 3.4 3.4L13 4.7" />
    </svg>
  );
}

/**
 * Trash can on the shared 16×16 grid: lid, handle, and a body with two
 * vertical slats — reads as "delete" at 14px without needing color.
 */
export function IconFingerprint({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M8 2.5c-1.6 0-3 .6-4 1.6" />
      <path d="M12.4 4.7C11.4 3.3 9.8 2.5 8 2.5" />
      <path d="M2.7 7.3c.2-1 .6-1.9 1.3-2.6" />
      <path d="M13.3 8c0-1.2-.3-2.3-.9-3.3" />
      <path d="M4.3 13c-.7-1.4-1-3-1-4.6" />
      <path d="M11.7 8.4c0 1.8-.3 3.5-1 4.9" />
      <path d="M8 5.6a3.2 3.2 0 0 0-3.2 3.2c0 1.5.3 2.9.9 4.2" />
      <path d="M11.2 8.8c0 1.6-.2 3-.6 4.2" />
      <path d="M8 8.1c-.4 0-.7.3-.7.7 0 1.6.2 3.1.7 4.5" />
    </svg>
  );
}

export function IconTrash({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M2.5 4h11" />
      <path d="M6.5 4V2.8c0-.4.3-.8.8-.8h1.4c.5 0 .8.4.8.8V4" />
      <path d="M4 4v8.4c0 .9.7 1.6 1.6 1.6h4.8c.9 0 1.6-.7 1.6-1.6V4" />
      <path d="M6.7 7v4M9.3 7v4" />
    </svg>
  );
}

/**
 * A storage box with its lid open a hair — reads as "archive" rather than
 * "delete": lid, box body, no lock or slats. Distinct silhouette from
 * `IconTrash` at 14px so the two actions are never confused at a glance.
 */
export function IconArchive({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <rect x="2" y="2.5" width="12" height="3" rx="1" />
      <path d="M3 5.5v6.9c0 .9.7 1.6 1.6 1.6h6.8c.9 0 1.6-.7 1.6-1.6V5.5" />
      <path d="M6.3 8.5h3.4" />
    </svg>
  );
}

/** A tray with an upward arrow — "restore" / unarchive. */
export function IconRestore({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M2.5 9.5v3.4c0 .9.7 1.6 1.6 1.6h7.8c.9 0 1.6-.7 1.6-1.6V9.5" />
      <path d="M8 10V2M5 4.5 8 1.5l3 3" />
    </svg>
  );
}

/** An upward arrow into a tray — "upload", distinct from `IconRestore`'s wider tray by its narrower, file-picker-adjacent silhouette. */
export function IconUpload({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M8 10.5v-9M4.8 4.8 8 1.5l3.2 3.3" />
      <path d="M2.5 10v2.9c0 .9.7 1.6 1.6 1.6h7.8c.9 0 1.6-.7 1.6-1.6V10" />
    </svg>
  );
}

export function IconPlay({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className={className}>
      <path d="M5.2 3.6a.9.9 0 0 1 1.35-.78l6.1 3.78a.9.9 0 0 1 0 1.54l-6.1 3.78a.9.9 0 0 1-1.35-.78V3.6Z" />
    </svg>
  );
}
