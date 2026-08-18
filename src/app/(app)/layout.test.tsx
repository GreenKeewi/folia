// src/app/(app)/layout.test.tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/notes/queries", () => ({
  listTagLabels: vi.fn(async () => ["biology", "chemistry"]),
}));
vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: vi.fn(async () => ({ email: "a@b.com" })),
  createServerSupabaseClient: vi.fn(async () => ({})),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/notes",
  useSearchParams: () => new URLSearchParams(),
}));

import AppLayout from "./layout";

describe("(app) layout", () => {
  it("wraps children in the AppShell sidebar", async () => {
    const ui = await AppLayout({ children: <p>Inner page</p> });
    render(ui);
    expect(screen.getByRole("link", { name: /new note/i })).toBeInTheDocument();
    expect(screen.getByText("Inner page")).toBeInTheDocument();
  });

  it("passes real tag labels through to the sidebar's chip list", async () => {
    const ui = await AppLayout({ children: <p>Inner page</p> });
    render(ui);
    expect(screen.getByRole("button", { name: "biology" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "chemistry" })).toBeInTheDocument();
  });
});
