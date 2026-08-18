export const SIGN_IN_PATH = "/sign-up";

/**
 * The app's canonical origin, used for any redirect URL that leaves the
 * server (emailed magic links, post-auth redirects). Deliberately NOT
 * derived from the incoming request's Host header — that header is
 * client-controlled and using it here would let an attacker redirect a
 * victim's magic-link email or post-auth redirect to an attacker-controlled
 * domain (host header injection / open redirect).
 */
export function trustedSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) {
    return configured.replace(/\/$/, "");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "NEXT_PUBLIC_SITE_URL must be set in production for auth redirects.",
    );
  }
  return "http://localhost:3000";
}

/**
 * Same origin, but for SEO metadata (canonical/OG URLs, sitemap, robots)
 * rather than auth redirects. Falls back instead of throwing: these values
 * are evaluated at build time, and a missing origin here is an SEO defect,
 * not the open-redirect risk that makes `trustedSiteUrl` strict.
 */
export function metadataSiteUrl(): string {
  // Treat empty/whitespace as unset: container builds may run without
  // NEXT_PUBLIC_* build args and must fall back, not crash on new URL("").
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return raw ? raw.replace(/\/$/, "") : "http://localhost:3000";
}

// The signed-in landing page: returning users land in their notes gallery,
// not the marketing page.
export const POST_LOGIN_PATH = "/notes";

const PROTECTED_PREFIXES = ["/record", "/notes"];

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Returns the path to redirect to, or null to let the request through.
 */
export function resolveAuthRedirect({
  pathname,
  isAuthenticated,
}: {
  pathname: string;
  isAuthenticated: boolean;
}): string | null {
  if (isAuthenticated) {
    if (pathname === "/" || pathname === SIGN_IN_PATH) {
      return POST_LOGIN_PATH;
    }
    return null;
  }

  if (isProtectedPath(pathname)) {
    return SIGN_IN_PATH;
  }

  return null;
}
