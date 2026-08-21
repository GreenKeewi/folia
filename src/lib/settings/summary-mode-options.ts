import type { SummaryMode } from "@/lib/structure/summary";

// Single source of truth for the default summary mode choices offered to
// users. The UI (settings-form.tsx) renders these as radio pills; the API
// (app/api/settings/route.ts) validates incoming values against the same
// set. Keep both in sync by importing from here.
export const SUMMARY_MODE_OPTIONS: { mode: SummaryMode; label: string }[] = [
  { mode: "detail", label: "Detail" },
  { mode: "short", label: "Short" },
  { mode: "explainer", label: "Explainer" },
  { mode: "study_guide", label: "Study Guide" },
];

export const SUMMARY_MODES = SUMMARY_MODE_OPTIONS.map((option) => option.mode);
