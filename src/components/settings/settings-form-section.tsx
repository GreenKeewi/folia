"use client";

import { SettingsForm } from "./settings-form";
import type { SummaryMode } from "@/lib/structure/summary";

export function SettingsFormSection({
  initialRetentionDays,
  initialSummaryMode,
}: {
  initialRetentionDays: number;
  initialSummaryMode: SummaryMode;
}) {
  const handleSave = async (settings: {
    archiveRetentionDays: number;
    defaultSummaryMode: SummaryMode;
  }) => {
    const response = await fetch("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (!response.ok) throw new Error("Could not save settings.");
  };

  return (
    <SettingsForm
      initialRetentionDays={initialRetentionDays}
      initialSummaryMode={initialSummaryMode}
      onSave={handleSave}
    />
  );
}
