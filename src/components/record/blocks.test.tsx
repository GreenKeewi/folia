import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import {
  BlockCard,
  ChartBlock,
  LatexBlock,
  LatexRender,
  MermaidBlock,
  StructuredBlockView,
  renderKatex,
} from "./blocks";
import type { StructuredBlock } from "./types";

vi.mock("mermaid", () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn(async (id: string, source: string) => ({
      svg: `<svg data-id="${id}">${source}</svg>`,
    })),
  },
}));

describe("renderKatex", () => {
  it("renders valid LaTeX to HTML", () => {
    const html = renderKatex("x^2");
    expect(html).toContain("katex");
  });

  it("returns a string (not null) for throwOnError:false malformed input", () => {
    // KaTeX with throwOnError:false renders an error span instead of throwing.
    const html = renderKatex("\\frac{1}");
    expect(typeof html).toBe("string");
  });
});

describe("BlockCard", () => {
  it("renders its label and children", () => {
    render(
      <BlockCard label="Math">
        <p>inner</p>
      </BlockCard>,
    );
    expect(screen.getByText("Math")).toBeInTheDocument();
    expect(screen.getByText("inner")).toBeInTheDocument();
  });
});

describe("LatexRender", () => {
  it("renders the given HTML when present", () => {
    render(<LatexRender html="<span>rendered</span>" source="x" />);
    expect(screen.getByTestId("latex-render")).toContainHTML("<span>rendered</span>");
  });

  it("falls back to raw source in a code element when html is null", () => {
    render(<LatexRender html={null} source="x^2" />);
    expect(screen.getByText("x^2").tagName).toBe("CODE");
  });
});

describe("LatexBlock", () => {
  it("renders inside a BlockCard labeled Math", () => {
    render(<LatexBlock source="x^2" />);
    expect(screen.getByText("Math")).toBeInTheDocument();
    expect(screen.getByTestId("latex-render")).toBeInTheDocument();
  });
});

describe("MermaidBlock", () => {
  it("renders the diagram label and eventually the rendered SVG", async () => {
    render(<MermaidBlock source="graph TD; A-->B" />);
    expect(screen.getByText("Diagram")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId("mermaid-render")).toBeInTheDocument();
    });
    expect(screen.getByTestId("mermaid-render").innerHTML).toContain("graph TD");
  });

  it("falls back to a <pre> of the raw source when mermaid import fails", async () => {
    const mermaid = await import("mermaid");
    (mermaid.default.render as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("bad diagram"),
    );

    render(<MermaidBlock source="bad" />);

    await waitFor(() => {
      expect(screen.getByText("bad").tagName).toBe("PRE");
    });
  });
});

describe("ChartBlock", () => {
  it("renders with the given title as the block label", () => {
    render(<ChartBlock title="Scores" points={[{ label: "A", value: 1 }]} />);
    expect(screen.getByText("Scores")).toBeInTheDocument();
    expect(screen.getByTestId("chart-render")).toBeInTheDocument();
  });

  it("defaults the label to 'Chart' when no title is given", () => {
    render(<ChartBlock points={[{ label: "A", value: 1 }]} />);
    expect(screen.getByText("Chart")).toBeInTheDocument();
  });
});

describe("StructuredBlockView", () => {
  it("renders a LatexBlock for kind='latex'", () => {
    const block: StructuredBlock = { id: "1", kind: "latex", source: "x" };
    render(<StructuredBlockView block={block} />);
    expect(screen.getByText("Math")).toBeInTheDocument();
  });

  it("renders a MermaidBlock for kind='mermaid'", () => {
    const block: StructuredBlock = { id: "1", kind: "mermaid", source: "graph TD" };
    render(<StructuredBlockView block={block} />);
    expect(screen.getByText("Diagram")).toBeInTheDocument();
  });

  it("renders a ChartBlock for kind='chart'", () => {
    const block: StructuredBlock = {
      id: "1",
      kind: "chart",
      points: [{ label: "A", value: 1 }],
    };
    render(<StructuredBlockView block={block} />);
    expect(screen.getByTestId("chart-render")).toBeInTheDocument();
  });
});
