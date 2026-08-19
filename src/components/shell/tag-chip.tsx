"use client";

import { useState } from "react";

export interface TagChipProps {
  label: string;
  selected: boolean;
  onToggle: () => void;
  /** Optional dropdown content, e.g. a date-range sub-filter. Rendered
   * below the chip when open. Chip shows a caret affordance when present. */
  dropdown?: React.ReactNode;
}

export function TagChip({ label, selected, onToggle, dropdown }: TagChipProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="t-avatar inline-flex flex-col">
      <span className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={selected}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-600 ${
            selected
              ? "border-sage-700 bg-sage-700 text-white"
              : "border-border-default bg-white text-stone-600 hover:border-sage-400 hover:text-sage-800"
          }`}
        >
          {label}
        </button>
        {dropdown && (
          <button
            type="button"
            aria-label={`Expand ${label} filter`}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="grid h-5 w-5 place-items-center rounded-full text-stone-400 transition-colors duration-200 ease-out hover:text-sage-700"
          >
            <span aria-hidden>{expanded ? "▴" : "▾"}</span>
          </button>
        )}
      </span>
      {dropdown && expanded && (
        <div className="folia-fade mt-1.5 rounded-xl border border-border-default bg-white p-2 shadow-sm">
          {dropdown}
        </div>
      )}
    </div>
  );
}
