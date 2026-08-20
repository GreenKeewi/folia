"use client";

import { useEffect, useId, useRef, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartPoint } from "@/lib/structure/detectors";
import type { StructuredBlock } from "./types";

/*
 * The two `dangerouslySetInnerHTML` uses below render library output, never raw
 * transcript text: KaTeX runs with the default `trust: false` (which rejects
 * \url and \html* command injection) and mermaid with `securityLevel: "strict"`
 * (which strips scripts and event handlers from node labels). Both escape the
 * input they are given, so no separate sanitizer pass is needed.
 */

export function BlockCard({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <figure className="my-5 rounded-2xl border border-border-default bg-canvas-raised p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
      <figcaption className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
        {label}
      </figcaption>
      {children}
    </figure>
  );
}

export function LatexBlock({ source }: { source: string }) {
  const html = renderKatex(source);

  return (
    <BlockCard label="Math">
      <LatexRender html={html} source={source} />
    </BlockCard>
  );
}

/** KaTeX-rendered math without the block card, for reuse in the editor. */
export function LatexRender({
  html,
  source,
}: {
  html: string | null;
  source: string;
}) {
  return html ? (
    <div
      data-testid="latex-render"
      className="overflow-x-auto text-lg text-stone-800"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  ) : (
    <code className="text-sm text-stone-600">{source}</code>
  );
}

/** KaTeX throws on malformed input; fall back to showing the raw source. */
export function renderKatex(source: string): string | null {
  try {
    return katex.renderToString(source, {
      displayMode: true,
      throwOnError: false,
      output: "html",
    });
  } catch {
    return null;
  }
}

export function MermaidBlock({ source }: { source: string }) {
  return (
    <BlockCard label="Diagram">
      <MermaidRender source={source} />
    </BlockCard>
  );
}

/** Mermaid-rendered diagram without the block card, for reuse in the editor. */
export function MermaidRender({ source }: { source: string }) {
  const id = useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    // Loaded lazily: mermaid is heavy and only needed once a diagram appears.
    void import("mermaid")
      .then(async ({ default: mermaid }) => {
        mermaid.initialize({
          startOnLoad: false,
          theme: "neutral",
          securityLevel: "strict",
        });
        const { svg: rendered } = await mermaid.render(`mermaid-${id}`, source);
        if (!cancelled) setSvg(rendered);
      })
      .catch(() => {
        if (!cancelled) setSvg(null);
      });

    return () => {
      cancelled = true;
    };
  }, [id, source]);

  return svg ? (
    <div
      ref={containerRef}
      data-testid="mermaid-render"
      className="overflow-x-auto [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  ) : (
    <pre className="overflow-x-auto text-xs text-stone-500">{source}</pre>
  );
}

export function ChartBlock({
  title,
  points,
}: {
  title?: string;
  points: ChartPoint[];
}) {
  return (
    <BlockCard label={title ?? "Chart"}>
      <ChartRender points={points} />
    </BlockCard>
  );
}

/** Recharts bar chart without the block card, for reuse in the editor. */
export function ChartRender({ points }: { points: ChartPoint[] }) {
  return (
    <div data-testid="chart-render" className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid stroke="#e7e5e4" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12, fill: "#78716c" }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fontSize: 12, fill: "#78716c" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip cursor={{ fill: "rgba(127,154,120,0.12)" }} />
          <Bar dataKey="value" fill="#7f9a78" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StructuredBlockView({ block }: { block: StructuredBlock }) {
  switch (block.kind) {
    case "latex":
      return <LatexBlock source={block.source} />;
    case "mermaid":
      return <MermaidBlock source={block.source} />;
    case "chart":
      return <ChartBlock title={block.title} points={block.points} />;
  }
}
