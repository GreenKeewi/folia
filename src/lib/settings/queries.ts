import type { SupabaseClient } from "@supabase/supabase-js";

export interface UserSettings {
  archiveRetentionDays: number;
}

const DEFAULT_RETENTION_DAYS = 30;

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
    .select("archive_retention_days")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return { archiveRetentionDays: DEFAULT_RETENTION_DAYS };

  return {
    archiveRetentionDays: (data as { archive_retention_days: number })
      .archive_retention_days,
  };
}

export async function updateUserSettings(
  supabase: SupabaseClient,
  userId: string,
  { archiveRetentionDays }: UserSettings,
): Promise<void> {
  const { error } = await supabase
    .from("user_settings")
    .upsert({ user_id: userId, archive_retention_days: archiveRetentionDays });

  if (error) throw new Error(error.message);
}
