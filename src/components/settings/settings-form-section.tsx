"use client";

import { SettingsForm } from "./settings-form";

export function SettingsFormSection({
  initialRetentionDays,
}: {
  initialRetentionDays: number;
}) {
  const handleSave = async (days: number) => {
    const response = await fetch("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ archiveRetentionDays: days }),
    });
    if (!response.ok) throw new Error("Could not save settings.");
  };

  return <SettingsForm initialRetentionDays={initialRetentionDays} onSave={handleSave} />;
}
