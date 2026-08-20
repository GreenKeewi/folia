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

  const content = (
    <>
      {isRecording && <RecordingTimer />}
      <Waveform levels={levels} active={isRecording} />
      <RecordButton status={status} onStart={onStart} onStop={onStop} />
    </>
  );

  if (isMobile) {
    return (
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 bg-gradient-to-t from-canvas via-canvas to-transparent pt-8"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 2.5rem)",
        }}
      >
        <div
          data-testid="recording-dock"
          data-draggable="false"
          className="pointer-events-auto mx-auto flex w-full max-w-3xl flex-col items-center gap-3 px-6"
        >
          {content}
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
        className="pointer-events-auto absolute bottom-10 left-1/2 flex -translate-x-1/2 cursor-grab flex-col items-center gap-3 rounded-3xl border border-sage-200/60 bg-canvas-raised/90 px-8 py-5 shadow-[0_20px_50px_-16px_rgba(62,83,59,0.35)] backdrop-blur active:cursor-grabbing"
      >
        {content}
      </motion.div>
    </div>
  );
}
