"use client";

import { useEffect, useState } from "react";
import { SUMMARY_MODE_OPTIONS } from "@/lib/settings/summary-mode-options";
import type { SummaryMode, SummaryModeContent } from "@/lib/structure/summary";

export interface FetchNoteSummary {
  (noteId: string, mode: SummaryMode, options?: { regenerate?: boolean }): Promise<{
    mode: SummaryMode;
    content: SummaryModeContent;
  }>;
}

const defaultFetchNoteSummary: FetchNoteSummary = async (noteId, mode, options) => {
  const params = new URLSearchParams({ mode });
  if (options?.regenerate) params.set("regenerate", "1");
  const response = await fetch(`/api/notes/${noteId}/summary?${params.toString()}`);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "We couldn't load that summary. Please try again.");
  }
  return response.json();
};

/**
 * The Summary tab: mode pills (Detail/Short/Explainer/Study Guide) nested
 * under it, each fetched from the cache-or-generate API route. While
 * recording, shows the live debounced summary instead and the mode pills
 * are disabled — final per-mode summaries only make sense once the
 * transcript is done changing.
 */
export function SummaryPanel({
  noteId,
  defaultMode,
  isRecording,
  liveSummary,
  fetchNoteSummary = defaultFetchNoteSummary,
}: {
  noteId: string;
  defaultMode: SummaryMode;
  isRecording: boolean;
  liveSummary: string;
  fetchNoteSummary?: FetchNoteSummary;
}) {
  const [mode, setMode] = useState<SummaryMode>(defaultMode);
  const [content, setContent] = useState<SummaryModeContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tracks the note+mode the current `content` belongs to. Without this,
  // switching mode pills renders the previous mode's summary under the new
  // label for the frames between the click and the fetch effect — and
  // `SummaryModeContentView` interprets `content` by the *new* mode, so e.g.
  // Detail text under Study Guide reads as "Not enough was said" instead of
  // showing anything real. Guarding the render by provenance makes a
  // mismatched frame unrenderable regardless of timing.
  const [contentFor, setContentFor] = useState<string | null>(null);
  const contentKey = `${noteId}:${mode}`;

  useEffect(() => {
    if (isRecording) return;
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchNoteSummary(noteId, mode);
        if (!cancelled) {
          setContent(result.content);
          setContentFor(`${noteId}:${mode}`);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error && err.message
              ? err.message
              : "We couldn't load that summary. Please try again.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [noteId, mode, isRecording, fetchNoteSummary]);

  if (isRecording) {
    return (
      <div id="summary-panel" role="tabpanel" aria-labelledby="summary-tab" className="mt-6">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-sage-700">
          Live notes
        </h2>
        {liveSummary ? (
          <p className="mt-2 font-note text-[15px] leading-relaxed text-stone-700">
            {liveSummary}
          </p>
        ) : (
          <p className="mt-2 text-sm italic text-stone-400">
            The summary will appear here as you keep talking.
          </p>
        )}
        <p className="mt-3 text-xs text-stone-400">
          A full summary in your chosen mode is generated once recording stops.
        </p>
      </div>
    );
  }

  return (
    <div id="summary-panel" role="tabpanel" aria-labelledby="summary-tab" className="mt-6">
      <div role="tablist" aria-label="Summary mode" className="flex flex-wrap gap-2">
        {SUMMARY_MODE_OPTIONS.map((option) => (
          <button
            key={option.mode}
            type="button"
            role="tab"
            aria-selected={mode === option.mode}
            onClick={() => setMode(option.mode)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 ease-out ${
              mode === option.mode
                ? "border-sage-600 bg-sage-600 text-white"
                : "border-stone-300 text-stone-700 hover:border-sage-400"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {loading && (
          <p role="status" className="text-sm italic text-stone-400">
            Generating summary…
          </p>
        )}
        {!loading && error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {!loading && !error && content && contentFor === contentKey && (
          <SummaryModeContentView mode={mode} content={content} />
        )}
      </div>
    </div>
  );
}

function SummaryModeContentView({
  mode,
  content,
}: {
  mode: SummaryMode;
  content: SummaryModeContent;
}) {
  if (mode === "study_guide") {
    const terms = content.terms ?? [];
    const questions = content.questions ?? [];
    if (terms.length === 0 && questions.length === 0) {
      return (
        <p className="text-sm italic text-stone-400">
          Not enough was said to build a study guide yet.
        </p>
      );
    }
    return (
      <div className="space-y-6">
        {terms.length > 0 && (
          <div>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
              Key terms
            </h3>
            <dl className="mt-2 space-y-2">
              {terms.map((term) => (
                <div key={term.term}>
                  <dt className="font-serif text-base text-stone-900">{term.term}</dt>
                  <dd className="font-note text-[15px] text-stone-700">{term.definition}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {questions.length > 0 && (
          <div>
            <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
              Review questions
            </h3>
            <ul className="mt-2 space-y-3">
              {questions.map((qa) => (
                <li key={qa.question}>
                  <p className="font-note text-[15px] font-medium text-stone-900">
                    {qa.question}
                  </p>
                  <p className="font-note text-[15px] text-stone-700">{qa.answer}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  const text = content.text ?? "";
  if (!text.trim()) {
    return (
      <p className="text-sm italic text-stone-400">
        Not enough was said to summarize yet.
      </p>
    );
  }

  return (
    <p className="whitespace-pre-line font-note text-[15px] leading-relaxed text-stone-700">
      {text}
    </p>
  );
}
