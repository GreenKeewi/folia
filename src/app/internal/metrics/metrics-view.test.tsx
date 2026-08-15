import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MetricsView } from "./metrics-view";
import type { RetentionMetrics } from "@/lib/analytics/metrics";

describe("MetricsView", () => {
  it("handles the zero-data state gracefully", () => {
    const metrics: RetentionMetrics = {
      returnRate: { activatedUsers: 0, d1Returned: 0, d7Returned: 0, d1Rate: 0, d7Rate: 0 },
      weeklyNotesPerActiveUser: [],
      timeToFirstRecording: { perUser: [], medianHours: 0, meanHours: 0 },
      vanity: { waitlistSignups: 0, totalNotes: 0 },
    };

    render(<MetricsView metrics={metrics} />);

    expect(screen.getByText("Retention metrics")).toBeInTheDocument();
    expect(screen.getByText("No notes recorded yet.")).toBeInTheDocument();
    expect(screen.getAllByText("No data yet").length).toBe(4);
    expect(screen.getAllByText("0", { exact: true }).length).toBeGreaterThan(0);
  });

  it("renders real metrics data, including vanity labeling", () => {
    const metrics: RetentionMetrics = {
      returnRate: { activatedUsers: 10, d1Returned: 3, d7Returned: 5, d1Rate: 0.3, d7Rate: 0.5 },
      weeklyNotesPerActiveUser: [
        { weekStart: "2026-01-05", activeUsers: 4, totalNotes: 8, notesPerActiveUser: 2 },
      ],
      timeToFirstRecording: {
        perUser: [
          {
            email: "a@example.com",
            invitedAt: "2026-01-01T00:00:00Z",
            firstRecordingAt: "2026-01-02T00:00:00Z",
            hoursToFirstRecording: 24,
          },
        ],
        medianHours: 24,
        meanHours: 24,
      },
      vanity: { waitlistSignups: 42, totalNotes: 8 },
    };

    render(<MetricsView metrics={metrics} />);

    expect(screen.getByText("30%")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("2026-01-05")).toBeInTheDocument();
    expect(screen.getByText("2.00")).toBeInTheDocument();
    expect(screen.getAllByText("24.0 hr").length).toBe(2);
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("context only, not success criteria")).toBeInTheDocument();
  });
});
