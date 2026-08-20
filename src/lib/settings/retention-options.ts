// Single source of truth for the archive retention choices offered to users.
// The UI (settings-form.tsx) renders these as radio options; the API
// (app/api/settings/route.ts) validates incoming values against the same
// set of days. Keep both in sync by importing from here — do not
// hardcode the day values in more than one place.
export const RETENTION_OPTIONS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 0, label: "Never" },
] as const;

export const RETENTION_DAYS = RETENTION_OPTIONS.map((option) => option.days);
