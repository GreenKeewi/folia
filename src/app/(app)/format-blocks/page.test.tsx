import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const getCurrentUserMock = vi.fn(async (..._args: unknown[]) => ({
  id: "user-1",
  email: "a@b.com",
}));

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: (...args: unknown[]) => getCurrentUserMock(...args),
}));

const redirectMock = vi.fn((path: string) => {
  throw new Error(`REDIRECT:${path}`);
});
vi.mock("next/navigation", () => ({
  redirect: (path: string) => redirectMock(path),
  usePathname: () => "/format-blocks",
}));

vi.mock("mermaid", () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn(async (id: string, source: string) => ({
      svg: `<svg data-source="${source}"></svg>`,
    })),
  },
}));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  getCurrentUserMock.mockClear();
  global.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
});

import FormatBlocksPage from "./page";

describe("Format blocks showcase page", () => {
  it("redirects signed-out visitors to sign in", async () => {
    getCurrentUserMock.mockResolvedValueOnce(null as never);

    await expect(FormatBlocksPage()).rejects.toThrow("REDIRECT:/sign-up");
    expect(redirectMock).toHaveBeenCalledWith("/sign-up");
  });

  it("renders one labeled section per block type with recognizable content", async () => {
    render(await FormatBlocksPage());

    expect(screen.getByRole("heading", { name: /block formatting vocabulary/i })).toBeInTheDocument();

    expect(screen.getByRole("region", { name: "Transcript" })).toBeInTheDocument();
    expect(screen.getByText(/derivative of position/i)).toBeInTheDocument();

    expect(screen.getByRole("region", { name: "Summary" })).toBeInTheDocument();
    expect(
      screen.getByText(/Velocity is the rate of change of position/),
    ).toBeInTheDocument();

    expect(screen.getByRole("region", { name: "Study guide" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Kinematics basics" })).toBeInTheDocument();

    expect(screen.getByRole("region", { name: "To-dos" })).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: /finish problem set 4/i }),
    ).toBeChecked();

    expect(screen.getByRole("region", { name: "Math" })).toBeInTheDocument();
    expect(screen.getByTestId("latex-render")).toBeInTheDocument();

    expect(screen.getByRole("region", { name: "Diagram" })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("mermaid-render").innerHTML).toContain("Position -->");
    });

    expect(screen.getByRole("region", { name: "Chart" })).toBeInTheDocument();
    expect(screen.getByTestId("chart-render")).toBeInTheDocument();

    expect(screen.getByRole("region", { name: "Flashcards" })).toBeInTheDocument();
    expect(screen.getByText("What is velocity?")).toBeInTheDocument();
  });
});
