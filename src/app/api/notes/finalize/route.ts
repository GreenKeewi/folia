import { getCurrentUser } from "@/lib/supabase/server";
import { finalizeNote } from "@/lib/finalize";
import type { RawTodo } from "@/lib/finalize";
import type { StructuredBlock } from "@/components/record/types";

export const dynamic = "force-dynamic";

/**
 * Runs the finalization pass over a finished recording and returns the
 * artifacts. Stateless by design: persisting the note (Phase 5 — the `notes`,
 * `note_blocks`, `tags` and `folders` tables) happens after this, so the client
 * gets the finalized data back and Phase 5 wires up the save.
 */

/** Roughly 12 hours of speech; past this something is wrong with the client. */
const MAX_TRANSCRIPT_CHARS = 400_000;
const MAX_TODOS = 500;
const MAX_BLOCKS = 500;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json(
      { error: "Please sign in to finish this note." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "We couldn't read that recording. Please try again." },
      { status: 400 },
    );
  }

  if (typeof body !== "object" || body === null) {
    return Response.json(
      { error: "We couldn't read that recording. Please try again." },
      { status: 400 },
    );
  }

  const { transcript, blocks, todos } = body as Record<string, unknown>;

  if (typeof transcript !== "string") {
    return Response.json(
      { error: "This note has no transcript to finish." },
      { status: 400 },
    );
  }

  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    return Response.json(
      {
        error:
          "This recording is too long to finish in one pass. Try splitting it into shorter notes.",
      },
      { status: 413 },
    );
  }

  try {
    const note = await finalizeNote({
      transcript,
      blocks: parseBlocks(blocks),
      todos: parseTodos(todos),
    });

    return Response.json({ note });
  } catch (error) {
    console.error("Note finalization failed", error);
    return Response.json(
      { error: "We couldn't finish this note. Your transcript is safe — try again." },
      { status: 500 },
    );
  }
}

/** Accepts only well-formed blocks; anything unrecognized is dropped, not fatal. */
function parseBlocks(value: unknown): StructuredBlock[] {
  if (!Array.isArray(value)) return [];

  return value.slice(0, MAX_BLOCKS).flatMap((entry): StructuredBlock[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const { id, kind, source, title, points } = entry as Record<string, unknown>;
    const blockId = typeof id === "string" ? id : "";
    if (!blockId) return [];

    if ((kind === "latex" || kind === "mermaid") && typeof source === "string") {
      return [{ id: blockId, kind, source }];
    }

    if (kind === "chart" && Array.isArray(points)) {
      const parsed = points.flatMap((point) => {
        if (typeof point !== "object" || point === null) return [];
        const { label, value: pointValue } = point as Record<string, unknown>;
        if (typeof label !== "string" || typeof pointValue !== "number") return [];
        if (!Number.isFinite(pointValue)) return [];
        return [{ label, value: pointValue }];
      });
      if (parsed.length === 0) return [];
      return [
        {
          id: blockId,
          kind: "chart",
          title: typeof title === "string" ? title : undefined,
          points: parsed,
        },
      ];
    }

    return [];
  });
}

function parseTodos(value: unknown): RawTodo[] {
  if (!Array.isArray(value)) return [];

  return value.slice(0, MAX_TODOS).flatMap((entry): RawTodo[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const { id, text, trigger, done } = entry as Record<string, unknown>;
    if (typeof text !== "string" || !text.trim()) return [];

    return [
      {
        id: typeof id === "string" ? id : undefined,
        text,
        trigger: typeof trigger === "string" ? trigger : undefined,
        done: done === true,
      },
    ];
  });
}
