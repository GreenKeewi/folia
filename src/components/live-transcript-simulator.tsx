"use client";

import React, { useState, useEffect, useRef } from "react";
import { IconPlay, IconCheck, IconWave } from "@/components/icons";
import { LatexBlock, MermaidRender, ChartRender } from "@/components/record/blocks";
import { TodoList } from "@/app/(app)/format-blocks/todo-list";
import { Pause, RotateCcw, Clock, Sparkles } from "lucide-react";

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
  { word: "us", time: 3.9 },
  { word: "velocity.", time: 4.2 },
  { word: "This", time: 4.5 },
  { word: "is", time: 4.8 },
  { word: "shown", time: 5.1 },
  { word: "as", time: 5.4 },
  { word: "v(t)", time: 5.7 },
  { word: "equals", time: 6.0 },
  { word: "dx", time: 6.3 },
  { word: "over", time: 6.6 },
  { word: "dt.", time: 6.9 },
  { word: "And", time: 7.2 },
  { word: "the", time: 7.5 },
  { word: "derivative", time: 7.8 },
  { word: "of", time: 8.1 },
  { word: "velocity", time: 8.4 },
  { word: "gives", time: 8.7 },
  { word: "us", time: 9.0 },
  { word: "acceleration,", time: 9.3 },
  { word: "which", time: 9.6 },
  { word: "is", time: 9.9 },
  { word: "a(t).", time: 10.2 },
  { word: "Please", time: 10.5 },
  { word: "make", time: 10.8 },
  { word: "sure", time: 11.1 },
  { word: "to", time: 11.4 },
  { word: "review", time: 11.7 },
  { word: "the", time: 12.0 },
  { word: "chain", time: 12.3 },
  { word: "rule", time: 12.6 },
  { word: "before", time: 12.9 },
  { word: "Thursday's", time: 13.2 },
  { word: "quiz.", time: 13.5 },
  { word: "We'll", time: 13.8 },
  { word: "finish", time: 14.1 },
  { word: "problem", time: 14.4 },
  { word: "set", time: 14.7 },
  { word: "4", time: 15.0 },
  { word: "to", time: 15.3 },
  { word: "practice.", time: 15.6 },
  { word: "And", time: 15.9 },
  { word: "we", time: 16.2 },
  { word: "can", time: 16.5 },
  { word: "chart", time: 16.8 },
  { word: "our", time: 17.1 },
  { word: "readings", time: 17.4 },
  { word: "from", time: 17.7 },
  { word: "zero", time: 18.0 },
  { word: "to", time: 18.3 },
  { word: "twelve", time: 18.6 },
  { word: "meters.", time: 18.9 },
  { word: "Let's", time: 19.2 },
  { word: "test:", time: 19.5 },
  { word: "what", time: 19.8 },
  { word: "is", time: 20.1 },
  { word: "velocity?", time: 20.4 },
  { word: "And", time: 20.7 },
  { word: "what", time: 21.0 },
  { word: "is", time: 21.3 },
  { word: "acceleration?", time: 21.6 },
  { word: "This", time: 21.9 },
  { word: "gives", time: 22.2 },
  { word: "a", time: 22.5 },
  { word: "flow:", time: 22.8 },
  { word: "position", time: 23.1 },
  { word: "leads", time: 23.4 },
  { word: "to", time: 23.7 },
  { word: "velocity,", time: 24.0 },
  { word: "and", time: 24.3 },
  { word: "velocity", time: 24.6 },
  { word: "leads", time: 24.9 },
  { word: "to", time: 25.2 },
  { word: "acceleration.", time: 25.5 },
];

const FORMULA_SOURCE = "v(t) = \\frac{d}{dt}x(t), \\quad a(t) = \\frac{d}{dt}v(t)";

const DIAGRAM_SOURCE = `flowchart LR
  Position -->|d/dt| Velocity
  Velocity -->|d/dt| Acceleration`;

const TODO_ITEMS = [
  { text: "Review the chain rule before Thursday's quiz", done: false },
  { text: "Finish problem set 4, questions 1-6", done: true },
  { text: "Watch the lecture recap on related rates", done: false },
];

const STUDY_GUIDE_SECTIONS = [
  {
    heading: "Kinematics basics",
    points: [
      "Position, velocity, and acceleration are related by successive derivatives.",
      "Velocity is the slope of the position-time graph.",
    ],
  },
  {
    heading: "Worked examples",
    points: [
      "A ball thrown upward decelerates at 9.8 m/s^2 until it reaches its peak.",
      "Constant velocity means zero acceleration.",
    ],
  },
];

const SUMMARY_TEXT =
  "Velocity is the rate of change of position; acceleration is the rate of change of velocity. Both are found by differentiating with respect to time.";

const CHART_POINTS = [
  { label: "t=0s", value: 0 },
  { label: "t=1s", value: 4 },
  { label: "t=2s", value: 8 },
  { label: "t=3s", value: 12 },
];

const FLASHCARDS = [
  { front: "What is velocity?", back: "The rate of change of position with respect to time." },
  { front: "What is acceleration?", back: "The rate of change of velocity with respect to time." },
];

export function LiveTranscriptSimulator() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [index, setIndex] = useState(0);
  const [revealedCards, setRevealedCards] = useState<Record<number, boolean>>({});
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Restart, Pause, Play
  const togglePlay = () => {
    setIsPlaying(!isPlaying);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setElapsedTime(0);
    setIndex(0);
    setRevealedCards({});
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
        if (nextElapsed >= 26) {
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

  // Scroll to bottom of right column as new blocks appear
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [elapsedTime > 1.0, elapsedTime > 4.0, elapsedTime > 7.0, elapsedTime > 10.0, elapsedTime > 13.0, elapsedTime > 16.0, elapsedTime > 19.0, elapsedTime > 22.0]);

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

  const toggleCard = (idx: number) => {
    setRevealedCards((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="mx-auto w-full max-w-5xl rounded-2xl border border-border-default bg-canvas/30 p-1.5 shadow-[0_8px_32px_-16px_rgba(63,83,59,0.15)] backdrop-blur-md">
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
            <div className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-stone-400" />
              <span className="tnum text-xs font-mono font-medium text-stone-500">
                {formatTime(elapsedTime)}
              </span>
            </div>
          </div>

          {/* Transcript Scroll Area */}
          <div className="relative mt-4 flex-1 min-h-[200px] md:min-h-[300px]">
            {activeTranscript.length === 0 ? (
              <p className="font-note text-stone-400 italic leading-relaxed">
                Click Play simulation to see Folia transcribe and parse structured blocks word-by-word in real time...
              </p>
            ) : (
              <p className="font-note text-base leading-loose text-stone-850">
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
                className="inline-flex items-center justify-center h-8 gap-1.5 rounded-full bg-sage-700 px-4 text-xs font-semibold uppercase tracking-wider text-white shadow-sm transition hover:bg-sage-800 active:scale-95"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </>
                ) : (
                  <>
                    <IconPlay className="h-3.5 w-3.5" />
                    Play simulation
                  </>
                )}
              </button>
              <button
                onClick={handleReset}
                className="inline-flex items-center justify-center h-8 gap-1 rounded-full border border-stone-250 px-3 text-xs font-semibold uppercase tracking-wider text-stone-600 transition hover:bg-stone-50 active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-sage-600 font-medium">
              <IconWave className="h-4 w-4 animate-pulse text-sage-700" />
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
            <span className="inline-flex items-center gap-1 rounded-full bg-sage-50 border border-sage-200 px-2 py-0.5 text-[10px] font-semibold text-sage-800">
              <Sparkles className="h-2.5 w-2.5 text-sage-700" />
              AI Classified
            </span>
          </div>

          <div
            ref={scrollContainerRef}
            className="mt-4 flex-1 space-y-5 overflow-y-auto max-h-[360px] pr-1 scroll-smooth"
          >
            {elapsedTime === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-center text-stone-400">
                <IconCheck className="mb-2 h-7 w-7 text-stone-300 stroke-[1.25]" />
                <p className="text-xs leading-relaxed max-w-[220px]">
                  Structured note blocks will populate automatically as they are detected.
                </p>
              </div>
            )}

            {/* 1. Transcript Block */}
            {elapsedTime >= 1.0 && (
              <div className="folia-rise bg-white p-5 rounded-2xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    Transcript block
                  </span>
                  <span className="text-[10px] text-sage-650 font-medium">0:01</span>
                </div>
                <div className="flex items-start gap-3">
                  <span className="tnum inline-flex shrink-0 items-center rounded-full border border-border-default px-2 py-0.5 text-[10px] text-stone-500">
                    0:01
                  </span>
                  <p className="font-note text-[15px] leading-relaxed text-stone-700">
                    {SIMULATED_TRANSCRIPT.slice(0, Math.min(index, 14)).map(w => w.word).join(" ")}
                    {index > 14 && " ..."}
                  </p>
                </div>
              </div>
            )}

            {/* 2. Math Block */}
            {elapsedTime >= 4.0 && (
              <div className="folia-rise bg-white p-5 rounded-2xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    Math formulae
                  </span>
                  <span className="text-[10px] text-sage-650 font-medium">0:04</span>
                </div>
                <LatexBlock source={FORMULA_SOURCE} />
              </div>
            )}

            {/* 3. Summary Block */}
            {elapsedTime >= 7.0 && (
              <div className="folia-rise bg-white p-5 rounded-2xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    Summary
                  </span>
                  <span className="text-[10px] text-sage-650 font-medium">0:07</span>
                </div>
                <p className="font-note text-[15px] leading-relaxed text-stone-700">
                  {SUMMARY_TEXT}
                </p>
              </div>
            )}

            {/* 4. Study Guide Block */}
            {elapsedTime >= 10.0 && (
              <div className="folia-rise bg-white p-5 rounded-2xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    Study guide
                  </span>
                  <span className="text-[10px] text-sage-650 font-medium">0:10</span>
                </div>
                {STUDY_GUIDE_SECTIONS.map((section) => (
                  <div key={section.heading} className="mt-3 first:mt-0">
                    <h4 className="font-serif text-[15px] font-semibold text-stone-900">{section.heading}</h4>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4">
                      {section.points.map((point) => (
                        <li key={point} className="font-note text-xs text-stone-600">
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {/* 5. To-Dos Block */}
            {elapsedTime >= 13.0 && (
              <div className="folia-rise bg-white p-5 rounded-2xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    To-dos
                  </span>
                  <span className="text-[10px] text-sage-650 font-medium">0:13</span>
                </div>
                <TodoList items={TODO_ITEMS} />
              </div>
            )}

            {/* 6. Chart Block */}
            {elapsedTime >= 16.0 && (
              <div className="folia-rise bg-white p-5 rounded-2xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    Chart
                  </span>
                  <span className="text-[10px] text-sage-650 font-medium">0:16</span>
                </div>
                <div className="rounded-xl border border-border-default bg-canvas-raised p-2">
                  <ChartRender points={CHART_POINTS} />
                </div>
              </div>
            )}

            {/* 7. Flashcards Block */}
            {elapsedTime >= 19.0 && (
              <div className="folia-rise bg-white p-5 rounded-2xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    Flashcards
                  </span>
                  <span className="text-[10px] text-sage-650 font-medium">0:19</span>
                </div>
                <div className="space-y-3">
                  {FLASHCARDS.map((card, idx) => (
                    <div
                      key={idx}
                      onClick={() => toggleCard(idx)}
                      className="cursor-pointer select-none rounded-[10px] border border-border-default bg-canvas-raised px-4 py-3.5 transition hover:bg-stone-50/50"
                    >
                      <div className="text-[10px] font-bold text-sage-600 uppercase tracking-wider mb-1">
                        Question {idx + 1} (Click to flip)
                      </div>
                      <div className="font-note text-[14px] font-semibold text-stone-900">
                        {card.front}
                      </div>
                      <div
                        className={`mt-2 border-t border-dashed border-stone-200 pt-2 font-note text-[13.5px] leading-relaxed text-stone-600 transition-all duration-300 ${
                          revealedCards[idx] ? "opacity-100 max-h-40" : "opacity-0 max-h-0 overflow-hidden pt-0 mt-0 border-t-0"
                        }`}
                      >
                        {card.back}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 8. Diagram Block */}
            {elapsedTime >= 22.0 && (
              <div className="folia-rise bg-white p-5 rounded-2xl border border-border-default shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">
                    Diagram
                  </span>
                  <span className="text-[10px] text-sage-650 font-medium">0:22</span>
                </div>
                <div className="rounded-xl border border-border-default bg-canvas-raised p-4">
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
