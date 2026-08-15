import { redirect } from "next/navigation";
import { getCurrentUser, createServiceRoleClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { getRetentionMetrics } from "@/lib/analytics/metrics";
import { MetricsView } from "./metrics-view";

// Branches on the session and reads live data, so it must never be
// prerendered.
export const dynamic = "force-dynamic";

/**
 * Internal retention-metrics dashboard (product doc §7).
 *
 * Gating note: for MVP simplicity this page only requires a signed-in
 * session — any authenticated user can view it. There is no user-facing
 * link to it. Real role-based admin gating (e.g. an `is_admin` flag checked
 * here) is a future improvement, tracked separately; do not treat this as
 * the final access-control story before a public launch.
 */
export default async function InternalMetricsPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  const supabase = createServiceRoleClient();
  const metrics = await getRetentionMetrics(supabase);

  return <MetricsView metrics={metrics} />;
}
