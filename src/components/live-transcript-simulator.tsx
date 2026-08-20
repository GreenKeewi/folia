"use client";

import React, { useState, useEffect, useRef } from "react";
import { IconPlay, IconCheck, IconWave } from "@/components/icons";
import { LatexBlock, MermaidRender } from "@/components/record/blocks";
import { TodoList } from "@/app/(app)/format-blocks/todo-list";

// The full transcript data to slide through.
const SIMULATED_TRANSCRIPT = [
  { word: "So", time: 0.1 },
  { word: "if", time: 0.3 },
  { word: "we", time: 0.5 },
  { word: "take", time: 0.7 },
  { word: "the", time: 0.9 },
  { word: "derivative", time: 1.2 },
  { word: "of", time: 1.5 },
  { word: "position", time: 1.8 },
  { word: "with", time: 2.1 },
  { word: "respect", time: 2.4 },
  { word: "to", time: 2.7 },
  { word: "time,", time: 3.0 },
  { word: "that", time: 3.3 },
  { word: "gives", time: 3.6 },
  { word: "us", time: 3.8 },
  { word: "velocity.", time: 4.2 },
  { word: "This", time: 5.0 },
  { word: "is", time: 5.3 },
  { word: "modeled", time: 5.6 },
  { word: "as", time: 5.9 },
  { word: "v(t)", time: 6.2 },
  { word: "equals", time: 6.5 },
  { word: "d", time: 6.8 },
  { word: "over", time: 7.1 },
  { word: "dt", time: 7.4 },
  { word: "x(t).", time: 7.8 }, // LaTeX block triggers here (approx 8s)
  { word: "And", time: 9.0 },
  { word: "the", time: 9.3 },
  { word: "derivative", time: 9.6 },
  { word: "of", time: 9.9 },
  { word: "velocity", time: 10.2 },
  { word: "gives", time: 10.5 },
  { word: "us", time: 10.8 },
  { word: "acceleration.", time: 11.2 },
  { word: "Please", time: 12.0 },
  { word: "make", time: 12.3 },
  { word: "sure", time: 12.6 },
  { word: "to", time: 12.9 },
  { word: "review", time: 13.2 },
  { word: "the", time: 13.5 },
  { word: "chain", time: 13.8 },
  { word: "rule", time: 14.1 },
  { word: "before", time: 14.4 },
  { word: "Thursday's", time: 14.7 },
  { word: "quiz.", time: 15.1 }, // TodoList block triggers here (approx 15s)
  { word: "This", time: 16.5 },
  { word: "gives", time: 16.8 },
  { word: "us", time: 17.1 },
  { word: "a", time: 17.4 },
  { word: "straightforward", time: 17.8 },
  { word: "flow", time: 18.2 },
  { word: "diagram:", time: 18.6 },
  { word: "position", time: 19.0 },
  { word: "leads", time: 19.3 },
  { word: "to", time: 19.6 },
  { word: "velocity,", time: 20.0 },
  { word: "which", time: 20.3 },
  { word: "finally", time: 20.6 },
  { word: "leads", time: 21.0 },
  { word: "to", time: 21.4 },
  { word: "acceleration.", time: 22.0 }, // Mermaid block triggers here (approx 22s)
];

const FORMULA_SOURCE = "v(t) = \\frac{d}{dt}x(t), \\quad a(t) = \\frac{d}{dt}v(t)";

const DIAGRAM_SOURCE = `flowchart LR
  Position -->|d/dt| Velocity
  Velocity -->|d/dt| Acceleration`;

const TODO_ITEMS = [
  { text: "Review the chain rule before Thursday's quiz", done: false },
  { text: "Work through kinetics practice problems", done: false },
];

export function LiveTranscriptSimulator() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [index, setIndex] = useState(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Restart, Pause, Play
  const togglePlay = () => {
    setIsPlaying(!isPlaying);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setElapsedTime(0);
    setIndex(0);
  };

  useEffect(() => {
    if (isPlaying) {
      const startTime = Date.now() - elapsedTime * 1000;
      intervalRef.current = setInterval(() => {
        const nextElapsed = (Date.now() - startTime) / 1000;
        setElapsedTime(nextElapsed);

        // Find matches in transcript
        let wordIndex = 0;
        while (
          wordIndex < SIMULATED_TRANSCRIPT.length &&
          SIMULATED_TRANSCRIPT[wordIndex].time <= nextElapsed
        ) {
          wordIndex++;
        }
        setIndex(wordIndex);

        // Stop if we hit the end
        if (nextElapsed >= 23) {
          setIsPlaying(false);
          if (intervalRef.current) clearInterval(intervalRef.current);
        }
      }, 50);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isPlaying, elapsedTime]);

  // Construct the active transcript string
  const activeTranscript = SIMULATED_TRANSCRIPT.slice(0, index)
    .map((item) => item.word)
    .join(" ");

  // Formatted seconds
  const formatTime = (secs: number) => {
    const s = Math.floor(secs % 60);
    const ms = Math.floor((secs * 10) % 10);
    return `0:${s.toString().padStart(2, "0")}.${ms}`;
  };

  return (
    <div className="mx-auto w-full max-w-4xl rounded-2xl border border-border-default bg-canvas/30 p-1 shadow-[0_8px_32px_-16px_rgba(63,83,59,0.15)] backdrop-blur-md">
      <div className="flex flex-col overflow-hidden rounded-[14px] bg-white shadow-sm md:flex-row">
        
        {/* Left Column: Live Audio Stream/Transcript */}
        <div className="flex flex-col border-b border-border-default p-6 md:w-1/2 md:border-b-0 md:border-r">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                {isPlaying && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75"></span>
                )}
                <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500"></span>
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Live transcription
              </span>
            </div>
            <span className="tnum text-xs font-mono font-medium text-stone-500">
              {formatTime(elapsedTime)}
            </span>
          </div>

          {/* Transcript Scroll Area */}
          <div className="relative mt-4 flex-1 min-h-[160px] md:min-h-[220px]">
            {activeTranscript.length === 0 ? (
              <p className="font-note text-stone-400 italic leading-relaxed">
                Click play to simulate live classroom lecture...
              </p>
            ) : (
              <p className="font-note text-base leading-loose text-stone-800">
                {activeTranscript}
                <span className="folia-caret" />
              </p>
            )}
          </div>

          {/* Action Row */}
          <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3">
            <div className="flex items-center gap-2">
              <button
                onClick={togglePlay}
                className="inline-flex items-center justify-center h-8 gap-1.5 rounded-full bg-sage-700 px-4 text-xs font-medium text-white shadow-sm transition hover:bg-sage-800 active:scale-95"
              >
                <IconPlay className={`h-3 w-3 ${isPlaying ? "rotate-90" : ""}`} />
                {isPlaying ? "Pause" : "Play simulation"}
              </button>
              <button
                onClick={handleReset}
                className="inline-flex items-center justify-center h-8 rounded-full border border-stone-200 px-3 text-xs font-medium text-stone-600 transition hover:bg-stone-50 active:scale-95"
              >
                Reset
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-sage-600">
              <IconWave className="h-4 w-4 animate-pulse" />
              <span>Real-time structuring active</span>
            </div>
          </div>
        </div>

        {/* Right Column: Live Formatted Blocks */}
        <div className="flex flex-col bg-stone-50/50 p-6 md:w-1/2">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Structured summary
            </span>
            <span className="text-[10px] rounded-full bg-sage-100 px-2 py-0.5 font-medium text-sage-800">
              AI Classified
            </span>
          </div>

          <div className="mt-4 flex-1 space-y-4 overflow-y-auto max-h-[300px] pr-1">
            {elapsedTime === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-center text-stone-400">
                <IconCheck className="mb-2 h-7 w-7 text-stone-300 stroke-[1.25]" />
                <p className="text-xs leading-relaxed max-w-[200px]">
                  Structured note blocks will populate automatically as they are detected.
                </p>
              </div>
            )}

            {/* LaTeX Formula Block */}
            {elapsedTime >= 7.8 && (
              <div className="folia-rise bg-white p-4 rounded-xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    Math Formula
                  </span>
                  <span className="text-[10px] text-sage-600 font-medium">Classified at 0:08</span>
                </div>
                <LatexBlock source={FORMULA_SOURCE} />
              </div>
            )}

            {/* To-do list Block */}
            {elapsedTime >= 15.1 && (
              <div className="folia-rise bg-white p-4 rounded-xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    Action items
                  </span>
                  <span className="text-[10px] text-sage-600 font-medium">Classified at 0:15</span>
                </div>
                <TodoList items={TODO_ITEMS} />
              </div>
            )}

            {/* Diagram Block */}
            {elapsedTime >= 22.0 && (
              <div className="folia-rise bg-white p-4 rounded-xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    Visual Diagram
                  </span>
                  <span className="text-[10px] text-sage-600 font-medium">Classified at 0:22</span>
                </div>
                <div className="mt-2 rounded-xl bg-canvas-raised p-3">
                  <MermaidRender source={DIAGRAM_SOURCE} />
                </div>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
