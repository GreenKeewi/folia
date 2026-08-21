import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert";

describe("Alert", () => {
  it("renders with the default variant and role=alert", () => {
    render(<Alert>Something happened</Alert>);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Something happened");
    expect(alert.className).toContain("border-sage-200");
  });

  it("applies the destructive variant classes", () => {
    render(<Alert variant="destructive">Failed</Alert>);
    expect(screen.getByRole("alert").className).toContain("border-red-200");
  });

  it("merges a custom className", () => {
    render(<Alert className="custom-alert">Content</Alert>);
    expect(screen.getByRole("alert")).toHaveClass("custom-alert");
  });

  it("renders AlertTitle, AlertDescription, and AlertAction with their slots", () => {
    render(
      <Alert>
        <AlertTitle>Heads up</AlertTitle>
        <AlertDescription>Details here</AlertDescription>
        <AlertAction>
          <button type="button">Dismiss</button>
        </AlertAction>
      </Alert>,
    );

    expect(screen.getByText("Heads up")).toHaveAttribute(
      "data-slot",
      "alert-title",
    );
    expect(screen.getByText("Details here")).toHaveAttribute(
      "data-slot",
      "alert-description",
    );
    expect(screen.getByRole("button", { name: "Dismiss" }).closest(
      '[data-slot="alert-action"]',
    )).not.toBeNull();
  });
});
