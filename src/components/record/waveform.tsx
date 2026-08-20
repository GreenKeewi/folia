"use client";

interface WaveformProps {
  levels: number[];
  active: boolean;
  size?: "default" | "compact";
}

const MIN_SCALE = 0.06;
const BAR_COUNT = 48;

export function Waveform({ levels, active, size = "default" }: WaveformProps) {
  // Keep a stable bar count so the control doesn't resize between states.
  const bars =
    levels.length === BAR_COUNT ? levels : normalizeBarCount(levels);
  const compact = size === "compact";

  return (
    <div
      role="img"
      aria-label={active ? "Audio input level" : "Audio input idle"}
      className={`flex items-center justify-center gap-[3px] ${compact ? "h-6" : "h-16"}`}
      aria-live="off"
    >
      {bars.map((level, index) => (
        <span
          key={index}
          data-testid="waveform-bar"
          className={
            active
              ? "w-[3px] rounded-full bg-sage-500/70 transition-[height] duration-100 ease-out"
              : "folia-wave-bar w-[3px] rounded-full bg-sage-300/50"
          }
          style={{
            height: `${Math.max(MIN_SCALE, active ? level : MIN_SCALE) * 100}%`,
            ...(active
              ? null
              : {
                  animationDelay: `${(index % 12) * 90}ms`,
                  animationDuration: `${1.6 + (index % 5) * 0.14}s`,
                  // The paused default is for gallery cards (hover to play);
                  // on the record screen the idle wave should always breathe.
                  animationPlayState: "running",
                }),
          }}
        />
      ))}
    </div>
  );
}

/** Reconcile whatever the recorder reports into the canonical bar count. */
function normalizeBarCount(levels: number[]): number[] {
  const out = new Array<number>(BAR_COUNT).fill(0);
  const step = levels.length > 0 ? levels.length / BAR_COUNT : 1;
  for (let i = 0; i < BAR_COUNT; i++) {
    out[i] = levels[Math.min(levels.length - 1, Math.floor(i * step))] ?? 0;
  }
  return out;
}
