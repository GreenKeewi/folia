import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/components/auth/hash-session-handler", () => ({
  HashSessionHandler: () => null,
}));

vi.mock("next/font/google", () => {
  const font = () => ({ variable: "--font-mock", className: "font-mock" });
  return { Inter: font, Instrument_Serif: font, Lora: font };
});

import RootLayout, { metadata } from "./layout";

describe("root layout", () => {
  it("renders children inside the body", () => {
    render(
      <RootLayout>
        <p>Inner content</p>
      </RootLayout>,
    );

    expect(screen.getByText("Inner content")).toBeInTheDocument();
  });

  it("sets Folia branding in metadata", () => {
    expect(metadata.title).toEqual({
      default: "Folia — You talk. Folia writes.",
      template: "%s — Folia",
    });
    expect(metadata.applicationName).toBe("Folia");
  });
});
