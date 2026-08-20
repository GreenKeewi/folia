// src/app/(app)/layout.test.tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: vi.fn(async () => ({ email: "a@b.com" })),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import AppLayout from "./layout";

describe("(app) layout", () => {
  it("wraps children in the AppShell sidebar", async () => {
    const ui = await AppLayout({ children: <p>Inner page</p> });
    render(ui);
    expect(screen.getByRole("button", { name: /new note/i })).toBeInTheDocument();
    expect(screen.getByText("Inner page")).toBeInTheDocument();
  });
});
