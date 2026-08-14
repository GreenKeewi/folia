"use client";

interface WaveformProps {
  levels: number[];
  active: boolean;
}

const MIN_SCALE = 0.06;

export function Waveform({ levels, active }: WaveformProps) {
  return (
    <div
      role="img"
      aria-label={active ? "Audio input level" : "Audio input idle"}
      className="flex h-16 items-center justify-center gap-[3px]"
    >
      {levels.map((level, index) => (
        <span
          key={index}
          data-testid="waveform-bar"
          className="w-[3px] rounded-full bg-sage-500/70 transition-[height] duration-100 ease-out"
          style={{
            height: `${Math.max(MIN_SCALE, active ? level : MIN_SCALE) * 100}%`,
          }}
        />
      ))}
    </div>
  );
}
