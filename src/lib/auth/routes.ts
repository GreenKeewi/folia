export const SIGN_IN_PATH = "/sign-up";

// Phase 5 will make this the /notes gallery once it exists.
export const POST_LOGIN_PATH = "/record";

const PROTECTED_PREFIXES = ["/record"];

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
