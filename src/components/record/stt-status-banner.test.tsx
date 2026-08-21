import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SttStatusBanner } from "./stt-status-banner";

describe("SttStatusBanner", () => {
  it("renders nothing when there is no notice", () => {
    render(<SttStatusBanner notice={null} />);
    expect(screen.queryByTestId("stt-status-banner")).not.toBeInTheDocument();
  });

  it("renders an info notice as a status region, not an alert", () => {
    render(
      <SttStatusBanner
        notice={{ severity: "info", message: "Switched transcription providers — nothing was lost." }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Switched transcription providers",
    );
  });

  it("renders a warning notice as an alert", () => {
    render(
      <SttStatusBanner
        notice={{
          severity: "warning",
          message: "We lost part of this recording just now — the rest is still being captured.",
        }}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("We lost part of this recording");
  });
});
