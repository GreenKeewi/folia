"use client";

import { useState } from "react";
import { RETENTION_OPTIONS } from "@/lib/settings/retention-options";
import { SUMMARY_MODE_OPTIONS } from "@/lib/settings/summary-mode-options";
import type { SummaryMode } from "@/lib/structure/summary";

export function SettingsForm({
  initialRetentionDays,
  initialSummaryMode,
  onSave,
}: {
  initialRetentionDays: number;
  initialSummaryMode: SummaryMode;
  onSave: (settings: { archiveRetentionDays: number; defaultSummaryMode: SummaryMode }) => Promise<void>;
}) {
  const [selected, setSelected] = useState(initialRetentionDays);
  const [summaryMode, setSummaryMode] = useState<SummaryMode>(initialSummaryMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      await onSave({ archiveRetentionDays: selected, defaultSummaryMode: summaryMode });
    } catch {
      setError("Could not save your settings. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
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
      </div>

      <div className="rounded-[var(--radius-panel)] border border-stone-200/70 bg-[var(--color-canvas-raised)] p-6">
        <h2 className="text-lg font-medium text-stone-800">Default summary mode</h2>
        <p className="mt-1 text-sm text-stone-500">
          New notes&rsquo; Summary tab opens to this detail level. You can still
          switch modes on any note.
        </p>
        <fieldset className="mt-4 flex flex-wrap gap-2">
          <legend className="sr-only">Default summary mode</legend>
          {SUMMARY_MODE_OPTIONS.map((option) => (
            <label
              key={option.mode}
              className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${
                summaryMode === option.mode
                  ? "border-sage-600 bg-sage-600 text-white"
                  : "border-stone-300 text-stone-700 hover:border-sage-400"
              }`}
            >
              <input
                type="radio"
                name="summaryMode"
                value={option.mode}
                checked={summaryMode === option.mode}
                onChange={() => setSummaryMode(option.mode)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </fieldset>
      </div>

      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="rounded-full bg-sage-700 px-5 py-2 text-sm font-medium text-white transition hover:bg-sage-800 disabled:opacity-60"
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
