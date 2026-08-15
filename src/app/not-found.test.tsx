import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import NotFound from "./not-found";

describe("not-found page", () => {
  it("renders on-brand copy explaining the page is missing", () => {
    render(<NotFound />);

    expect(
      screen.getByRole("heading", { name: /lost the thread/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/isn.t on this page/i),
    ).toBeInTheDocument();
  });

  it("links back to the home page", () => {
    render(<NotFound />);

    const link = screen.getByRole("link", { name: /back to folia/i });
    expect(link).toHaveAttribute("href", "/");
  });
});
