"use client";

import { useState } from "react";
import { RETENTION_OPTIONS } from "@/lib/settings/retention-options";

export function SettingsForm({
  initialRetentionDays,
  onSave,
}: {
  initialRetentionDays: number;
  onSave: (days: number) => Promise<void>;
}) {
  const [selected, setSelected] = useState(initialRetentionDays);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      await onSave(selected);
    } catch {
      setError("Could not save your settings. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[var(--radius-panel)] border border-stone-200/70 bg-[var(--color-canvas-raised)] p-6">
      <h2 className="text-lg font-medium text-stone-800">Archive retention</h2>
      <p className="mt-1 text-sm text-stone-500">
        Archived notes are permanently deleted after this period. Changing it
        does not affect already-archived notes — only notes you archive after
        saving this setting.
      </p>
      <fieldset className="mt-4 space-y-2">
        <legend className="sr-only">Retention period</legend>
        {RETENTION_OPTIONS.map((option) => (
          <label
            key={option.days}
            className="flex items-center gap-2 text-sm text-stone-700"
          >
            <input
              type="radio"
              name="retention"
              value={option.days}
              checked={selected === option.days}
              onChange={() => setSelected(option.days)}
              className="accent-sage-600"
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="mt-5 rounded-full bg-sage-700 px-5 py-2 text-sm font-medium text-white transition hover:bg-sage-800 disabled:opacity-60"
      >
        {saving ? "Saving…" : "Save"}
      </button>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
