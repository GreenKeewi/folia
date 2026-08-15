import type { RetentionMetrics } from "@/lib/analytics/metrics";

function formatPercent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

function formatHours(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 48) return `${hours.toFixed(1)} hr`;
  return `${(hours / 24).toFixed(1)} days`;
}

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="rounded-2xl border border-sage-200 bg-white/70 p-6 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-sage-300 hover:shadow-[0_2px_4px_rgba(28,25,23,0.03),0_12px_28px_-14px_rgba(63,83,59,0.2)]">
      <p className="text-xs font-medium tracking-wide text-sage-700 uppercase">
        {label}
      </p>
      <p className="mt-2 font-serif text-4xl text-stone-900">{value}</p>
      {detail && <p className="mt-1 text-sm text-stone-500">{detail}</p>}
    </div>
  );
}

/**
 * Pure presentational component — renders whatever `RetentionMetrics` it's
 * given, including all-zero data, so it's easy to unit test without a
 * database.
 */
export function MetricsView({ metrics }: { metrics: RetentionMetrics }) {
  const { returnRate, weeklyNotesPerActiveUser, timeToFirstRecording, vanity } = metrics;

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-16">
      <p className="mb-2 inline-flex rounded-full border border-sage-200 bg-white/70 px-3 py-1 text-xs tracking-wide text-sage-700 uppercase">
        Internal
      </p>
      <h1 className="font-serif text-5xl text-stone-900">Retention metrics</h1>
      <p className="mt-3 max-w-2xl text-stone-600">
        What the MVP is meant to measure (see product doc &sect;7): whether
        people who record one note come back to record another. Signup and
        note-volume totals are shown for context only &mdash; they are not
        success criteria.
      </p>

      <section aria-labelledby="return-rate-heading" className="folia-rise mt-10">
        <h2
          id="return-rate-heading"
          className="text-sm font-semibold tracking-wide text-stone-700 uppercase"
        >
          Return-to-record rate
        </h2>
        <div className="folia-stagger mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Activated users"
            value={String(returnRate.activatedUsers)}
            detail="Recorded at least 1 note"
          />
          <StatCard
            label="D1 return rate"
            value={
              returnRate.activatedUsers === 0
                ? "No data yet"
                : formatPercent(returnRate.d1Rate)
            }
            detail={`${returnRate.d1Returned} returned within 1 day`}
          />
          <StatCard
            label="D7 return rate"
            value={
              returnRate.activatedUsers === 0
                ? "No data yet"
                : formatPercent(returnRate.d7Rate)
            }
            detail={`${returnRate.d7Returned} returned within 7 days`}
          />
        </div>
      </section>

      <section aria-labelledby="weekly-notes-heading" className="mt-10">
        <h2
          id="weekly-notes-heading"
          className="text-sm font-semibold tracking-wide text-stone-700 uppercase"
        >
          Notes per active user, by week
        </h2>
        {weeklyNotesPerActiveUser.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-sage-200 bg-white/70 p-6 text-stone-600">
            No notes recorded yet.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-2xl border border-sage-200 bg-white/70">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-sage-200 text-xs tracking-wide text-sage-700 uppercase">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Week of
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Active users
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Total notes
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Notes / active user
                  </th>
                </tr>
              </thead>
              <tbody>
                {weeklyNotesPerActiveUser.map((week) => (
                  <tr key={week.weekStart} className="border-b border-sage-100 last:border-0">
                    <td className="px-4 py-3 text-stone-800">{week.weekStart}</td>
                    <td className="px-4 py-3 text-stone-800">{week.activeUsers}</td>
                    <td className="px-4 py-3 text-stone-800">{week.totalNotes}</td>
                    <td className="px-4 py-3 text-stone-800">
                      {week.notesPerActiveUser.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="ttfr-heading" className="mt-10">
        <h2
          id="ttfr-heading"
          className="text-sm font-semibold tracking-wide text-stone-700 uppercase"
        >
          Time to first recording
          <span className="ml-2 rounded-full border border-stone-300 px-2 py-0.5 text-[10px] font-normal tracking-normal text-stone-500 normal-case">
            secondary / friction metric
          </span>
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatCard
            label="Median, invite to first recording"
            value={
              timeToFirstRecording.perUser.length === 0
                ? "No data yet"
                : formatHours(timeToFirstRecording.medianHours)
            }
          />
          <StatCard
            label="Mean, invite to first recording"
            value={
              timeToFirstRecording.perUser.length === 0
                ? "No data yet"
                : formatHours(timeToFirstRecording.meanHours)
            }
            detail={`${timeToFirstRecording.perUser.length} invited user${
              timeToFirstRecording.perUser.length === 1 ? "" : "s"
            } with a first recording`}
          />
        </div>
      </section>

      <section aria-labelledby="vanity-heading" className="mt-10">
        <h2
          id="vanity-heading"
          className="text-sm font-semibold tracking-wide text-stone-700 uppercase"
        >
          Vanity metrics
          <span className="ml-2 rounded-full border border-stone-300 px-2 py-0.5 text-[10px] font-normal tracking-normal text-stone-500 normal-case">
            context only, not success criteria
          </span>
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatCard label="Waitlist signups" value={String(vanity.waitlistSignups)} />
          <StatCard label="Total notes" value={String(vanity.totalNotes)} />
        </div>
      </section>
    </div>
  );
}
