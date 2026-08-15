/**
 * Admin allowlist for internal-only pages (e.g. /internal/metrics).
 *
 * MVP approach: a comma-separated email allowlist in ADMIN_EMAILS, checked
 * case-insensitively. This is deliberately simple — there is no `is_admin`
 * column or roles table yet — but it is a REAL access-control check, not a
 * placeholder: unset or empty ADMIN_EMAILS means nobody is an admin, not
 * everybody. Replace with a proper roles table if/when there's more than a
 * couple of internal operators.
 */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;

  const allowlist = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  if (allowlist.length === 0) return false;

  return allowlist.includes(email.toLowerCase());
}
