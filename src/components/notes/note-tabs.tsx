"use client";

export type NoteTab = "transcript" | "summary";

/**
 * Transcript / Summary tab switcher. Defaults to Transcript while recording
 * (the caller controls `active` and passes the right initial value — this
 * component is just the switcher UI), but either tab is selectable at any
 * time, during or after recording.
 */
export function NoteTabs({
  active,
  onChange,
}: {
  active: NoteTab;
  onChange: (tab: NoteTab) => void;
}) {
  const tabs: { id: NoteTab; label: string }[] = [
    { id: "transcript", label: "Transcript" },
    { id: "summary", label: "Summary" },
  ];

  return (
    <div role="tablist" aria-label="Note view" className="flex gap-1 border-b border-border-default">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`${tab.id}-tab`}
          aria-selected={active === tab.id}
          aria-controls={`${tab.id}-panel`}
          onClick={() => onChange(tab.id)}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors duration-150 ease-out ${
            active === tab.id
              ? "border-sage-600 text-sage-800"
              : "border-transparent text-stone-400 hover:text-stone-600"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
