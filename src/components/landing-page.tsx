"use client";

import React, { useState } from "react";
import { WaitlistForm } from "@/components/waitlist-form";
import { Logo } from "@/components/logo";
import { Reveal } from "@/components/reveal";
import { LiveTranscriptSimulator } from "@/components/live-transcript-simulator";
import {
  IconArrowRight,
  IconLeaf,
  IconCheck,
  IconPlay,
  IconWave,
  IconNote,
  IconArchive,
} from "@/components/icons";
import {
  BookOpen,
  Calendar,
  Layers,
  Sparkles,
  ChevronDown,
  ArrowUpRight,
  FileDown,
  Clock,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { LatexBlock, MermaidRender, ChartRender } from "@/components/record/blocks";
import { TodoList } from "@/app/(app)/format-blocks/todo-list";

// --- Use Case Tabs Mock Data (directly aligned with /format-blocks structure) ---
const CLASS_USE_CASE = {
  title: "Lectures & Academic Classes",
  description: "Perfect for statistics, physics, math, and linear lectures. Folia captures math and graphs, and creates structured flashcards for studying.",
  blocks: [
    {
      id: "formula",
      label: "Live Math Rendering",
      content: <LatexBlock source="v(t) = \\frac{d}{dt}x(t), \\quad a(t) = \\frac{d}{dt}v(t)" />,
    },
    {
      id: "flashcard",
      label: "Auto-Generated Study Cards",
      content: (
        <dl className="mt-3 space-y-3">
          <div className="rounded-xl border border-border-default bg-canvas-raised px-4 py-3">
            <dt className="font-note text-[15px] font-semibold text-stone-900">What is acceleration?</dt>
            <dd className="mt-1 font-note text-[15px] leading-snug text-stone-700">The rate of change of velocity with respect to time.</dd>
          </div>
        </dl>
      ),
    },
  ],
};

const WORK_USE_CASE = {
  title: "Office Meetings & Standups",
  description: "Keep teams synchronized. Instantly track decision trees, action list items, and summary timelines without taking notes manually.",
  blocks: [
    {
      id: "todo",
      label: "Extracted Checklist Tasks",
      content: (
        <TodoList
          items={[
            { text: "Amit: update the telemetry documentation on wiki", done: false },
            { text: "Sarah: schedule follow-up release demo for Tuesday", done: true },
          ]}
        />
      ),
    },
    {
      id: "diagram",
      label: "Extracted Team Process Diagram",
      content: (
        <div className="mt-2 rounded-xl border border-border-default bg-canvas-raised p-4">
          <MermaidRender
            source={`flowchart LR
  Draft -->|Review Approval| Production
  Production -->|Feedback Loop| Draft`}
          />
        </div>
      ),
    },
  ],
};

const BRAINDUMP_USE_CASE = {
  title: "Personal Journal & Brainstorms",
  description: "Think out loud. Describe concepts and see them turn into clean paragraphs and progress charts.",
  blocks: [
    {
      id: "summary",
      label: "Running Structured Summary",
      content: (
        <p className="mt-2 font-note text-[15.5px] leading-relaxed text-stone-700 italic border-l-2 border-sage-300 pl-3">
          "The core loop structures audio input progressively down to formatted blocks in real-time, removing transcription walls and focusing entirely on high retention metrics."
        </p>
      ),
    },
    {
      id: "chart",
      label: "Metrics & Time Tracker Chart",
      content: (
        <div className="mt-2 rounded-xl border border-border-default bg-canvas-raised p-4">
          <ChartRender
            points={[
              { label: "Idea", value: 2 },
              { label: "Draft", value: 5 },
              { label: "Review", value: 8 },
              { label: "Published", value: 12 },
            ]}
          />
        </div>
      ),
    },
  ],
};

// --- FAQ Data ---
const FAQS = [
  {
    question: "Is Folia really free?",
    answer: "Yes, Folia is completely free. Live transcription, block structuring, and notes exporting operate in-browser without usage tier limits. There are no credit cards required to use the system.",
  },
  {
    question: "How does live structuring work on device?",
    answer: "Folia streams active mic audio through an automatic STT provider chain. As transcriptions flow in, our parser detects patterns (like math formulas or task lists) and formats them into distinct, structured cards.",
  },
  {
    question: "Can I export my generated summaries?",
    answer: "Absolutely. Every note can be instantly copied to clipboard as formatted Markdown, or downloaded as a local file, ready to drop into Notion, Obsidian, or Google Docs.",
  },
  {
    question: "Is my personal audio private?",
    answer: "Yes. The audio is streamed directly to the transcription API and never stored permanently on our servers. Your structured notes are saved locally to your browser and, if logged in, securely synced with Supabase, under strict default RLS policies.",
  },
];

export function LandingPage() {
  const [activeTab, setActiveTab] = useState<"class" | "work" | "braindump">("class");
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);

  const getUseCaseData = () => {
    switch (activeTab) {
      case "class":
        return CLASS_USE_CASE;
      case "work":
        return WORK_USE_CASE;
      case "braindump":
        return BRAINDUMP_USE_CASE;
    }
  };

  const activeUseCase = getUseCaseData();

  return (
    <div className="folia-grain-bg min-h-dvh flex flex-col selection:bg-sage-200 selection:text-stone-900">
      
      {/* Sticky Premium Header */}
      <header className="sticky top-0 z-50 w-full border-b border-border-default/50 bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl h-16 items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="inline-flex items-center gap-1 rounded-full border border-sage-350 bg-sage-50 px-2 py-0.5 text-[10px] font-medium text-sage-800">
              <Sparkles className="h-2.5 w-2.5" />
              100% Free
            </span>
          </div>

          {/* Desktop Navigation Links */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-xs font-semibold uppercase tracking-wider text-stone-600 transition hover:text-sage-800">
              Features
            </a>
            <a href="#simulator" className="text-xs font-semibold uppercase tracking-wider text-stone-600 transition hover:text-sage-800">
              Simulation
            </a>
            <a href="#use-cases" className="text-xs font-semibold uppercase tracking-wider text-stone-600 transition hover:text-sage-800">
              Use Cases
            </a>
            <a href="#faq" className="text-xs font-semibold uppercase tracking-wider text-stone-600 transition hover:text-sage-800">
              FAQ
            </a>
          </nav>

          {/* Authentication Actions */}
          <div className="flex items-center gap-4">
            <a
              href="/sign-up"
              className="text-xs font-semibold uppercase tracking-wider text-stone-600 transition hover:text-sage-800"
            >
              Log in
            </a>
            <a
              href="#waitlist"
              className="inline-flex items-center justify-center rounded-full bg-sage-700 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white shadow-sm transition hover:bg-sage-800"
            >
              Get Started
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1">
        
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-12 pb-16 md:pt-20 md:pb-24">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-40 h-[36rem] bg-[radial-gradient(60%_60%_at_50%_40%,var(--color-sage-100)_0%,transparent_70%)] opacity-80"
          />
          
          <div className="relative mx-auto max-w-4xl px-6 text-center">
            
            {/* Minimalist Pill Badge */}
            <div className="inline-flex items-center gap-2 rounded-full border border-border-default bg-white/70 px-3.5 py-1 shadow-sm md:mb-6">
              <span className="h-1.5 w-1.5 rounded-full bg-sage-500 animate-pulse" />
              <span className="text-[11px] font-semibold text-stone-600 uppercase tracking-widest">
                No limit live transcriptions
              </span>
            </div>

            {/* Title - Matches Vitest Heading Expectation */}
            <h1 className="folia-rise font-serif text-5xl leading-[1.05] tracking-[-0.02em] text-stone-900 mt-6 sm:text-7xl">
              You talk. <em className="text-sage-700 italic">Folia writes.</em>
            </h1>
            
            {/* Descriptive Subtitle outlining target audiences & features */}
            <p className="folia-rise folia-rise-1 mx-auto mt-6 max-w-2xl text-[16px] md:text-[18px] leading-relaxed text-stone-600 font-normal">
              A professional-grade live transcription app for class lectures, office meetings, and study groups. 
              Folia listens, processes audio in-browser, and automatically formats math equations, flowcharts, 
              and action checklists in real time—completely free.
            </p>

            {/* Email Waitlist Input Block */}
            <div
              id="waitlist"
              className="folia-rise folia-rise-2 mx-auto mt-8 max-w-md scroll-mt-24"
            >
              <WaitlistForm />
            </div>
          </div>
        </section>

        {/* Live Simulator View */}
        <section id="simulator" className="mx-auto w-full max-w-5xl px-6 py-8 md:py-16 scroll-mt-20">
          <Reveal>
            <div className="text-center mb-10">
              <h2 className="font-serif text-3xl text-stone-900 sm:text-4xl">
                Experience real-time notes
              </h2>
              <p className="mt-2 text-sm text-stone-500 max-w-md mx-auto">
                Play the live transcription simulator below to see how spoken syntax transforms automatically into formatted blocks.
              </p>
            </div>
            <LiveTranscriptSimulator />
          </Reveal>
        </section>

        {/* Use Cases Section (shadCN Styled tabs) */}
        <section id="use-cases" className="border-t border-border-default/40 bg-stone-50/30 py-16 md:py-24 scroll-mt-20">
          <div className="mx-auto w-full max-w-5xl px-6">
            <Reveal>
              <div className="text-center">
                <h2 className="font-serif text-3xl text-stone-900 sm:text-4xl">
                  Built for every setting
                </h2>
                <p className="mt-3 text-sm text-stone-500 max-w-md mx-auto">
                  Tuned algorithms structure your inputs depending on the context of your environment.
                </p>
              </div>

              {/* Minimalist Tabs Header */}
              <div className="mt-8 flex justify-center">
                <div className="inline-flex rounded-full border border-border-default bg-white p-1 shadow-sm">
                  <button
                    onClick={() => setActiveTab("class")}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
                      activeTab === "class"
                        ? "bg-sage-700 text-white shadow-sm"
                        : "text-stone-500 hover:text-stone-800"
                    }`}
                  >
                    Class & Lecture
                  </button>
                  <button
                    onClick={() => setActiveTab("work")}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
                      activeTab === "work"
                        ? "bg-sage-700 text-white shadow-sm"
                        : "text-stone-500 hover:text-stone-800"
                    }`}
                  >
                    Office & Work
                  </button>
                  <button
                    onClick={() => setActiveTab("braindump")}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
                      activeTab === "braindump"
                        ? "bg-sage-700 text-white shadow-sm"
                        : "text-stone-500 hover:text-stone-800"
                    }`}
                  >
                    Personal Note
                  </button>
                </div>
              </div>

              {/* Use Case Visual Grid */}
              <div className="mt-10 grid gap-8 overflow-hidden rounded-2xl border border-border-default bg-white p-6 shadow-sm min-h-[350px] md:grid-cols-5 md:p-8">
                
                {/* Text Metadata */}
                <div className="flex flex-col justify-center md:col-span-2">
                  <span className="text-[10px] font-bold text-sage-600 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5" />
                    Target Use Case
                  </span>
                  <h3 className="font-serif text-2xl text-stone-900 md:text-3xl">
                    {activeUseCase.title}
                  </h3>
                  <p className="mt-4 text-sm leading-relaxed text-stone-605 text-stone-500">
                    {activeUseCase.description}
                  </p>
                </div>

                {/* Simulated Output Blocks */}
                <div className="flex flex-col gap-4 justify-center md:col-span-3">
                  {activeUseCase.blocks.map((block) => (
                    <div key={block.id} className="rounded-xl border border-border-default bg-stone-50/50 p-4">
                      <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                        {block.label}
                      </div>
                      {block.content}
                    </div>
                  ))}
                </div>

              </div>
            </Reveal>
          </div>
        </section>

        {/* Bento Grid Features (shadCN-style Cards) */}
        <section id="features" className="mx-auto w-full max-w-5xl px-6 py-16 md:py-24 scroll-mt-20">
          <Reveal>
            <div className="text-center mb-12">
              <h2 className="font-serif text-3xl text-stone-900 sm:text-4xl">
                Tuned for active production
              </h2>
              <p className="mt-3 text-sm text-stone-500 max-w-md mx-auto">
                No walls of flat text. Robust engines build formatting vocabulary directly from your mic.
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              
              {/* Card 1 */}
              <div className="group rounded-2xl border border-border-default bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage-50 text-sage-700">
                  <IconWave className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-stone-900">Live Block Parsing</h3>
                <p className="mt-2 text-xs leading-relaxed text-stone-500">
                  Transcriptions are classified into math formulas, code blocks, lists, and diagrams as you lecture.
                </p>
              </div>

              {/* Card 2 */}
              <div className="group rounded-2xl border border-border-default bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage-50 text-sage-700">
                  <Terminal className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-stone-900">LaTeX Rendering</h3>
                <p className="mt-2 text-xs leading-relaxed text-stone-500">
                  Instantly renders physics formulas and equations correctly using standard mathematical LaTeX markup.
                </p>
              </div>

              {/* Card 3 */}
              <div className="group rounded-2xl border border-border-default bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage-50 text-sage-700">
                  <Layers className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-stone-900">Mermaid Diagrams</h3>
                <p className="mt-2 text-xs leading-relaxed text-stone-500">
                  Draw flowcharts, timeline diagrams, and workflow graphics on the fly with Mermaid parsing.
                </p>
              </div>

              {/* Card 4 */}
              <div className="group rounded-2xl border border-border-default bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage-50 text-sage-700">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-stone-900">Private & Secure</h3>
                <p className="mt-2 text-xs leading-relaxed text-stone-500">
                  Notes are stored browser-locally. Persist to secure Supabase nodes behind strict user access policies.
                </p>
              </div>

              {/* Card 5 */}
              <div className="group rounded-2xl border border-border-default bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage-50 text-sage-700">
                  <FileDown className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-stone-900">Clean Exports</h3>
                <p className="mt-2 text-xs leading-relaxed text-stone-500">
                  Export structured summaries to clean Markdown format to share with classmates, coworkers, or wikis.
                </p>
              </div>

              {/* Card 6 */}
              <div className="group rounded-2xl border border-border-default bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sage-50 text-sage-700">
                  <Clock className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-stone-900">100% Free Forever</h3>
                <p className="mt-2 text-xs leading-relaxed text-stone-500">
                  No subscription models. Live-recording loops and note collections are completely free and open.
                </p>
              </div>

            </div>
          </Reveal>
        </section>

        {/* Collapsible FAQ Section */}
        <section id="faq" className="border-t border-border-default/45 bg-stone-50/20 py-16 md:py-24 scroll-mt-20">
          <div className="mx-auto w-full max-w-3xl px-6">
            <Reveal>
              <div className="text-center mb-10">
                <h2 className="font-serif text-3xl text-stone-900 sm:text-4xl">
                  Frequently Answered
                </h2>
                <p className="mt-3 text-sm text-stone-500">
                  Everything you need to know about Folia's in-browser voice note platform.
                </p>
              </div>

              <div className="space-y-4">
                {FAQS.map((faq, index) => {
                  const isOpen = expandedFaq === index;
                  return (
                    <div
                      key={index}
                      className="overflow-hidden rounded-xl border border-border-default bg-white shadow-sm transition"
                    >
                      <button
                        onClick={() => setExpandedFaq(isOpen ? null : index)}
                        className="flex w-full items-center justify-between px-5 py-4 text-left font-semibold text-stone-850 text-stone-800 transition hover:bg-stone-50/50"
                      >
                        <span className="text-sm font-medium">{faq.question}</span>
                        <ChevronDown
                          className={`h-4 w-4 text-stone-400 transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      <div
                        className={`transition-all duration-200 ease-out overflow-hidden ${
                          isOpen ? "max-h-52 border-t border-stone-100" : "max-h-0"
                        }`}
                      >
                        <p className="px-5 py-4 font-note text-xs leading-relaxed text-stone-500">
                          {faq.answer}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Reveal>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="relative overflow-hidden border-t border-border-default">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_0%,var(--color-sage-50)_100%)]"
          />
          <div className="relative mx-auto max-w-2xl px-6 py-20 text-center md:py-24">
            <IconLeaf className="folia-float mx-auto h-5 w-5 text-sage-500" />
            <h2 className="mt-4 font-serif text-4xl tracking-[-0.02em] text-stone-900 sm:text-5xl">
              Be there when it opens.
            </h2>
            <p className="mt-4 text-sm text-stone-500">
              We're letting invitees in progressively. Drop your email below to reserve your free spot.
            </p>
            <div className="mx-auto mt-8 max-w-md">
              <WaitlistForm />
            </div>
          </div>
        </section>

      </main>

      {/* Footer */}
      <footer className="border-t border-border-default/50 px-6 py-8 text-center text-xs text-stone-400 bg-white">
        &copy; {new Date().getFullYear()} Folia. Developed for classes, lectures, and workspaces.
      </footer>

    </div>
  );
}
