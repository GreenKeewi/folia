"use client";

import type { DurationBucket, SubjectOption } from "@/lib/notes/queries";

export interface FilterState {
  subjectId: string | null;
  durationBucket: DurationBucket | null;
  recentlyEdited: boolean;
  unreadOnly: boolean;
}

export interface FilterBarProps {
  subjects: SubjectOption[];
  filters: FilterState;
  onFiltersChange: (next: FilterState) => void;
}

const DURATION_OPTIONS: { value: DurationBucket; label: string }[] = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Medium" },
  { value: "long", label: "Long" },
];

/**
 * The notes list's filter row, relocated here from the sidebar's old tag
 * chips (see docs/superpowers/specs/2026-08-18-notes-filters-v2-design.md).
 * Lives under the search box on /notes, not in the shell.
 */
export function FilterBar({ subjects, filters, onFiltersChange }: FilterBarProps) {
  const selectClass =
    "rounded-full border border-border-default bg-white px-3 py-1.5 text-xs text-stone-700 shadow-sm transition-colors duration-200 ease-out focus:border-sage-400 focus:outline-none";
  const chipClass = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-200 ease-out ${
      active
        ? "border-sage-600 bg-sage-100 text-sage-800"
        : "border-border-default bg-white text-stone-600 hover:border-sage-300 hover:text-sage-800"
    }`;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filter notes">
      <label className="sr-only" htmlFor="filter-duration">
        Duration
      </label>
      <select
        id="filter-duration"
        className={selectClass}
        value={filters.durationBucket ?? ""}
        onChange={(e) =>
          onFiltersChange({
            ...filters,
            durationBucket: (e.target.value || null) as DurationBucket | null,
          })
        }
      >
        <option value="">Any duration</option>
        {DURATION_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <label className="sr-only" htmlFor="filter-subject">
        Subject
      </label>
      <select
        id="filter-subject"
        className={selectClass}
        value={filters.subjectId ?? ""}
        onChange={(e) => onFiltersChange({ ...filters, subjectId: e.target.value || null })}
      >
        <option value="">Any subject</option>
        {subjects.map((subject) => (
          <option key={subject.id} value={subject.id}>
            {subject.label}
          </option>
        ))}
      </select>

      <button
        type="button"
        className={chipClass(filters.recentlyEdited)}
        aria-pressed={filters.recentlyEdited}
        onClick={() => onFiltersChange({ ...filters, recentlyEdited: !filters.recentlyEdited })}
      >
        Recently edited
      </button>

      <button
        type="button"
        className={chipClass(filters.unreadOnly)}
        aria-pressed={filters.unreadOnly}
        onClick={() => onFiltersChange({ ...filters, unreadOnly: !filters.unreadOnly })}
      >
        Unread
      </button>
    </div>
  );
}
