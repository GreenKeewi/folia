import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { getUserSettings, updateUserSettings } from "@/lib/settings/queries";
import { RETENTION_DAYS } from "@/lib/settings/retention-options";
import { SUMMARY_MODES } from "@/lib/settings/summary-mode-options";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  try {
    const supabase = await createServerSupabaseClient();
    const settings = await getUserSettings(supabase, user.id);
    return Response.json(settings);
  } catch (error) {
    console.error("Failed to load settings", error);
    return Response.json(
      { error: "We couldn't load your settings. Please try again." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  // Strictly the offered set, not just any non-negative number: a huge
  // value passes a range check but overflows Date's range at archive time,
  // permanently breaking archiving for that user.
  const { archiveRetentionDays, defaultSummaryMode } = (body ?? {}) as Record<
    string,
    unknown
  >;
  if (
    typeof archiveRetentionDays !== "number" ||
    !RETENTION_DAYS.includes(
      archiveRetentionDays as (typeof RETENTION_DAYS)[number],
    )
  ) {
    return Response.json(
      { error: `archiveRetentionDays must be one of: ${RETENTION_DAYS.join(", ")}.` },
      { status: 400 },
    );
  }

  if (
    typeof defaultSummaryMode !== "string" ||
    !SUMMARY_MODES.includes(defaultSummaryMode as (typeof SUMMARY_MODES)[number])
  ) {
    return Response.json(
      { error: `defaultSummaryMode must be one of: ${SUMMARY_MODES.join(", ")}.` },
      { status: 400 },
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    await updateUserSettings(supabase, user.id, {
      archiveRetentionDays,
      defaultSummaryMode: defaultSummaryMode as (typeof SUMMARY_MODES)[number],
    });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Failed to save settings", error);
    return Response.json(
      { error: "We couldn't save your settings. Please try again." },
      { status: 500 },
    );
  }
}
