import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getCurrentUser = vi.fn();
const createServiceRoleClient = vi.fn();
const getRetentionMetrics = vi.fn();
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServiceRoleClient: () => createServiceRoleClient(),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => redirect(path),
}));

vi.mock("@/lib/analytics/metrics", () => ({
  getRetentionMetrics: (...args: unknown[]) => getRetentionMetrics(...args),
}));

import InternalMetricsPage from "./page";

const EMPTY_METRICS = {
  returnRate: { activatedUsers: 0, d1Returned: 0, d7Returned: 0, d1Rate: 0, d7Rate: 0 },
  weeklyNotesPerActiveUser: [],
  timeToFirstRecording: { perUser: [], medianHours: 0, meanHours: 0 },
  vanity: { waitlistSignups: 0, totalNotes: 0 },
};

describe("/internal/metrics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects an unauthenticated visitor to sign-in", async () => {
    getCurrentUser.mockResolvedValue(null);

    await expect(InternalMetricsPage()).rejects.toThrow("NEXT_REDIRECT:/sign-up");
    expect(redirect).toHaveBeenCalledWith("/sign-up");
    expect(getRetentionMetrics).not.toHaveBeenCalled();
  });

  it("renders the dashboard for a signed-in user, even with zero data", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1", email: "n@example.com" });
    createServiceRoleClient.mockReturnValue({});
    getRetentionMetrics.mockResolvedValue(EMPTY_METRICS);

    render(await InternalMetricsPage());

    expect(screen.getByText("Retention metrics")).toBeInTheDocument();
    expect(screen.getAllByText("No data yet").length).toBeGreaterThan(0);
    expect(screen.getByText("No notes recorded yet.")).toBeInTheDocument();
    expect(redirect).not.toHaveBeenCalled();
  });
});
