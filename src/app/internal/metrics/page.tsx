import { notFound, redirect } from "next/navigation";
import { getCurrentUser, createServiceRoleClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { isAdminEmail } from "@/lib/auth/admin";
import { getRetentionMetrics } from "@/lib/analytics/metrics";
import { MetricsView } from "./metrics-view";

// Branches on the session and reads live data, so it must never be
// prerendered.
export const dynamic = "force-dynamic";

/**
 * Internal retention-metrics dashboard (product doc §7). Contains per-user
 * email addresses and cross-user aggregate data via a service-role client,
 * so this MUST be restricted to real admins, not just any signed-in user.
 * Gated via ADMIN_EMAILS (see src/lib/auth/admin.ts) — unauthorized
 * visitors (including signed-in non-admins) get a 404, not a 403, so the
 * page's existence isn't disclosed.
 */
export default async function InternalMetricsPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  if (!isAdminEmail(user.email)) {
    notFound();
  }

  const supabase = createServiceRoleClient();
  const metrics = await getRetentionMetrics(supabase);

  return <MetricsView metrics={metrics} />;
}
