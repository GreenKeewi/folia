/**
 * Detection layer: decides whether a transcript segment should render as math,
 * a diagram, or a chart. Pure functions returning the render source — kept free
 * of KaTeX/Mermaid/Recharts imports so detection is testable on its own.
 */

export interface ChartPoint {
  label: string;
  value: number;
}

export interface DetectedChart {
  title?: string;
  points: ChartPoint[];
}

/* ---------------------------------- LaTeX --------------------------------- */

/** Explicit delimiters people dictate or type into notes. */
const LATEX_DELIMITED =
  /(?:\$\$([\s\S]+?)\$\$|\$([^$\n]+)\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\))/;

/** A backslash command plus math structure — e.g. "\frac{a}{b}", "x^2 + \sqrt{y}". */
const LATEX_COMMAND = /\\(?:frac|sqrt|sum|int|alpha|beta|theta|pi|infty|cdot|times|leq|geq|neq)\b/;

/** Bare algebra: has an operator and a superscript/subscript or equality. */
const BARE_MATH = /^[\s\w+\-*/^=(){}[\].,\\]+$/;

export function detectLatex(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const delimited = LATEX_DELIMITED.exec(trimmed);
  if (delimited) {
    const body = delimited.slice(1).find(Boolean);
    return body ? body.trim() : null;
  }

  if (LATEX_COMMAND.test(trimmed)) return trimmed;

  // "E = mc^2" style: an equals sign, a power, and no prose-length word runs.
  if (
    BARE_MATH.test(trimmed) &&
    /[=]/.test(trimmed) &&
    /[\^_]|\d/.test(trimmed) &&
    trimmed.split(/\s+/).length <= 12
  ) {
    return trimmed;
  }

  return null;
}

/* --------------------------------- Mermaid -------------------------------- */

const MERMAID_KEYWORDS =
  /^\s*(?:graph\s+(?:TD|TB|LR|RL|BT)|flowchart\s+(?:TD|TB|LR|RL|BT)|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie(?:\s+title)?|journey|mindmap)\b/m;

/** Spoken cues for a process: arrows, or "A leads to B leads to C". */
const ARROW_CHAIN = /(?:^|\s)\S+\s*(?:-->|->|→)\s*\S+/;
const SPOKEN_FLOW = /\b(?:then|leads to|goes to|flows into)\b/i;

export function detectMermaid(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (MERMAID_KEYWORDS.test(trimmed)) return trimmed;

  if (ARROW_CHAIN.test(trimmed)) {
    const nodes = trimmed
      .split(/\s*(?:-->|->|→)\s*/)
      .map((node) => node.trim())
      .filter(Boolean);
    if (nodes.length >= 2) return toFlowchart(nodes);
  }

  // "first X, then Y, then Z" — needs at least two hops to be worth a diagram.
  const hops = trimmed.split(/\s*,?\s*\b(?:then|leads to|goes to|flows into)\b\s*/i);
  if (SPOKEN_FLOW.test(trimmed) && hops.length >= 3) {
    const nodes = hops
      .map((hop) => hop.replace(/^(?:first|and)\s+/i, "").replace(/[.,]$/, "").trim())
      .filter(Boolean);
    if (nodes.length >= 3) return toFlowchart(nodes);
  }

  return null;
}

function toFlowchart(nodes: string[]): string {
  const edges = nodes
    .slice(0, -1)
    .map((node, i) => `  ${id(i)}[${escapeLabel(node)}] --> ${id(i + 1)}[${escapeLabel(nodes[i + 1])}]`);
  return ["flowchart LR", ...edges].join("\n");
}

const id = (index: number) => `N${index}`;
const escapeLabel = (label: string) => `"${label.replace(/"/g, "'")}"`;

/* ---------------------------------- Chart --------------------------------- */

/** "January 40, February 55" or "sales: 40, marketing: 55" or "40% for ads". */
const PAIR_PATTERNS: readonly RegExp[] = [
  /([A-Za-z][\w'&\- ]{0,30}?)\s*[:=]\s*(-?\d[\d,]*(?:\.\d+)?)\s*%?/g,
  // No "at": "we met at 3 and left at 5" is prose, not a series.
  /([A-Za-z][\w'&\- ]{0,30}?)\s+(?:was|were|is|hit)\s+(-?\d[\d,]*(?:\.\d+)?)\s*%?/gi,
  /(-?\d[\d,]*(?:\.\d+)?)\s*%?\s+(?:for|in|from)\s+([A-Za-z][\w'&\- ]{0,30}?)(?=[,.;]|\s+and\b|$)/gi,
];

const CHART_INTENT =
  /\b(?:chart|graph|plot|breakdown|split|distribution|revenue|sales|percent|percentage|share|growth|users|signups)\b/i;

const MIN_POINTS = 2;

export function detectChart(text: string): DetectedChart | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  for (const [index, pattern] of PAIR_PATTERNS.entries()) {
    const numberFirst = index === 2;
    const points = collectPoints(trimmed, pattern, numberFirst);
    if (points.length >= MIN_POINTS) {
      // Loose numeric lists need an explicit cue so ordinary prose with numbers
      // ("we met at 3, left at 5") does not become a chart.
      if (numberFirst && !CHART_INTENT.test(trimmed)) continue;
      return { title: detectChartTitle(trimmed), points };
    }
  }

  return null;
}

function collectPoints(
  text: string,
  pattern: RegExp,
  numberFirst: boolean,
): ChartPoint[] {
  const points: ChartPoint[] = [];
  const seen = new Set<string>();

  for (const match of text.matchAll(new RegExp(pattern.source, pattern.flags))) {
    const rawLabel = (numberFirst ? match[2] : match[1]).trim();
    const rawValue = numberFirst ? match[1] : match[2];
    const value = Number(rawValue.replace(/,/g, ""));
    const label = rawLabel.replace(/^(?:and|the)\s+/i, "").trim();

    if (!label || !Number.isFinite(value) || seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    points.push({ label, value });
  }

  return points;
}

function detectChartTitle(text: string): string | undefined {
  const match = /^(?:(?:here'?s|show|make|draw)\s+(?:a|the)\s+)?([\w ]{3,40}?)\s*(?:chart|graph|breakdown|split)\b/i.exec(
    text,
  );
  const title = match?.[1]?.trim();
  return title ? `${title.charAt(0).toUpperCase()}${title.slice(1)}` : undefined;
}
