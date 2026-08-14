import type { ChartPoint } from "@/lib/structure/detectors";

export interface TodoItem {
  id: string;
  text: string;
  /** Which heuristic cue fired, surfaced as a hint in the UI. */
  trigger: string;
  done: boolean;
}

export type StructuredBlock =
  | { id: string; kind: "latex"; source: string }
  | { id: string; kind: "mermaid"; source: string }
  | { id: string; kind: "chart"; title?: string; points: ChartPoint[] };
