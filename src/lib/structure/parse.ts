import type { StructuredBlock } from "@/components/record/types";
import type { RawTodo } from "@/lib/finalize/types";

/**
 * Parsers for the recording artifacts a browser posts back to the server.
 * Everything here is untrusted input, so each parser drops entries it does not
 * recognize rather than throwing — one malformed block should never cost the
 * user the rest of the note.
 */

export const MAX_TODOS = 500;
export const MAX_BLOCKS = 500;

export function parseStructuredBlocks(value: unknown): StructuredBlock[] {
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

export function parseRawTodos(value: unknown): RawTodo[] {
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
