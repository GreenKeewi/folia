import type { SupabaseClient } from "@supabase/supabase-js";
import type { SummaryMode } from "@/lib/structure/summary";

export interface UserSettings {
  archiveRetentionDays: number;
  defaultSummaryMode: SummaryMode;
}

const DEFAULT_RETENTION_DAYS = 30;
const DEFAULT_SUMMARY_MODE: SummaryMode = "detail";

/**
 * Reads the signed-in user's settings. Sign-up does not create a
 * `user_settings` row — the row appears on first save — so a missing row is
 * the default state, not an error, and answers with the default retention.
 */
export async function getUserSettings(
  supabase: SupabaseClient,
  userId: string,
): Promise<UserSettings> {
  const { data, error } = await supabase
    .from("user_settings")
    .select("archive_retention_days, default_summary_mode")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) {
    return {
      archiveRetentionDays: DEFAULT_RETENTION_DAYS,
      defaultSummaryMode: DEFAULT_SUMMARY_MODE,
    };
  }

  const row = data as {
    archive_retention_days: number;
    default_summary_mode: SummaryMode | null;
  };
  return {
    archiveRetentionDays: row.archive_retention_days,
    defaultSummaryMode: row.default_summary_mode ?? DEFAULT_SUMMARY_MODE,
  };
}

export async function updateUserSettings(
  supabase: SupabaseClient,
  userId: string,
  { archiveRetentionDays, defaultSummaryMode }: UserSettings,
): Promise<void> {
  const { error } = await supabase.from("user_settings").upsert({
    user_id: userId,
    archive_retention_days: archiveRetentionDays,
    default_summary_mode: defaultSummaryMode,
  });

  if (error) throw new Error(error.message);
}
