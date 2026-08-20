"use client";

import { useRef } from "react";
import { motion } from "motion/react";
import { RecordButton, RecordingTimer } from "./record-button";
import { Waveform } from "./waveform";
import { useMediaQuery } from "./use-media-query";
import type { RecordingStatus } from "./use-recording-session";

interface RecordingDockProps {
  status: RecordingStatus;
  levels: number[];
  onStart: () => void;
  onStop: () => void;
}

/**
 * Floating dock on wide viewports (draggable anywhere within the viewport,
 * defaults to bottom-center) that collapses into the fixed bottom bar below
 * `sm` — matching the layout record-screen.tsx used inline before this
 * component existed.
 */
export function RecordingDock({
  status,
  levels,
  onStart,
  onStop,
}: RecordingDockProps) {
  const isMobile = useMediaQuery("(max-width: 639px)");
  const constraintsRef = useRef<HTMLDivElement | null>(null);
  const isRecording = status === "recording";

  if (isMobile) {
    return (
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1rem)",
        }}
      >
        <div
          data-testid="recording-dock"
          data-draggable="false"
          className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-sage-200/60 bg-canvas-raised/95 px-3 py-2 shadow-[0_12px_30px_-10px_rgba(62,83,59,0.4)] backdrop-blur"
        >
          <RecordButton status={status} onStart={onStart} onStop={onStop} size="compact" />
          <Waveform levels={levels} active={isRecording} size="compact" />
          {isRecording && <RecordingTimer />}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={constraintsRef}
      className="pointer-events-none fixed inset-0"
    >
      <motion.div
        data-testid="recording-dock"
        data-draggable="true"
        drag
        dragConstraints={constraintsRef}
        dragMomentum={false}
        dragElastic={0.08}
        className="pointer-events-auto absolute bottom-10 left-1/2 flex -translate-x-1/2 cursor-grab items-center gap-3 rounded-full border border-sage-200/60 bg-canvas-raised/90 px-4 py-2.5 shadow-[0_16px_40px_-14px_rgba(62,83,59,0.35)] backdrop-blur active:cursor-grabbing"
      >
        <RecordButton status={status} onStart={onStart} onStop={onStop} size="compact" />
        <Waveform levels={levels} active={isRecording} size="compact" />
        {isRecording && <RecordingTimer />}
      </motion.div>
    </div>
  );
}
