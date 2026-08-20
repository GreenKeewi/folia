import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { AppHeader } from "@/components/app-header";
import {
  ChartRender,
  LatexRender,
  MermaidRender,
  renderKatex,
} from "@/components/record/blocks";

export const dynamic = "force-dynamic";

const SECTIONS = [
  { id: "transcript", label: "Transcript" },
  { id: "summary", label: "Summary" },
  { id: "study-guide", label: "Summary — study guide" },
  { id: "todo", label: "To-dos" },
  { id: "formula", label: "Math" },
  { id: "diagram", label: "Diagram" },
  { id: "chart", label: "Chart" },
  { id: "flashcard", label: "Flashcards" },
] as const;

const TRANSCRIPT_TEXT =
  "So if we take the derivative of position with respect to time, that gives us velocity — and if we take the derivative of velocity, we get acceleration. That's the chain we'll build on for the rest of the unit.";

const SUMMARY_TEXT =
  "Velocity is the rate of change of position; acceleration is the rate of change of velocity. Both are found by differentiating with respect to time.";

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

const TODO_ITEMS = [
  { text: "Review the chain rule before Thursday's quiz", done: false },
  { text: "Finish problem set 4, questions 1-6", done: true },
  { text: "Watch the lecture recap on related rates", done: false },
];

const FORMULA_SOURCE = "v(t) = \\frac{d}{dt}x(t), \\quad a(t) = \\frac{d}{dt}v(t)";

const DIAGRAM_SOURCE = `flowchart LR
  Position -->|d/dt| Velocity
  Velocity -->|d/dt| Acceleration`;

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

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
      {children}
    </h2>
  );
}

/**
 * Internal, dev-facing showcase of every AI-generated block type in one
 * place, so design/product can eyeball the formatting vocabulary without
 * digging through real notes. Statically renders hand-authored examples —
 * it doesn't call the formatting pipeline.
 */
export default async function FormatBlocksPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-6 pb-24 pt-6 sm:pt-10">
      <AppHeader />

      <div className="mt-8">
        <h1 className="font-serif text-2xl text-stone-900">Block formatting vocabulary</h1>
        <p className="mt-2 text-sm text-stone-500">
          One example of every block type the AI formatter can produce, for internal reference.
        </p>

        <nav aria-label="Block types" className="mt-4 flex flex-wrap gap-2">
          {SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="rounded-full border border-border-default px-3 py-1 text-xs text-stone-500 transition-colors duration-150 ease-out hover:border-sage-400 hover:text-sage-700"
            >
              {section.label}
            </a>
          ))}
        </nav>

        <div className="mt-10 space-y-10">
          <section id="transcript" aria-label="Transcript">
            <SectionHeading>Transcript</SectionHeading>
            <div className="mt-2 flex items-start gap-3">
              <span className="tnum mt-1 inline-flex shrink-0 items-center rounded-full border border-border-default px-2.5 py-0.5 text-[11px] text-stone-500">
                0:42
              </span>
              <p className="font-note text-lg leading-[1.85] text-stone-800">{TRANSCRIPT_TEXT}</p>
            </div>
          </section>

          <section id="summary" aria-label="Summary">
            <SectionHeading>Summary</SectionHeading>
            <p className="mt-2 font-note text-[15px] leading-relaxed text-stone-700">
              {SUMMARY_TEXT}
            </p>
          </section>

          <section id="study-guide" aria-label="Study guide">
            <SectionHeading>Summary — study guide</SectionHeading>
            {STUDY_GUIDE_SECTIONS.map((section) => (
              <div key={section.heading} className="mt-4">
                <h3 className="font-serif text-lg text-stone-900">{section.heading}</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {section.points.map((point) => (
                    <li key={point} className="font-note text-[15px] text-stone-700">
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <section id="todo" aria-label="To-dos">
            <SectionHeading>To-dos</SectionHeading>
            <ul className="mt-3 space-y-2">
              {TODO_ITEMS.map((todo, index) => (
                <li
                  key={`${todo.text}-${index}`}
                  className="flex items-start gap-3 rounded-xl border border-border-default bg-canvas-raised px-4 py-3"
                >
                  <input
                    type="checkbox"
                    checked={todo.done}
                    readOnly
                    aria-label={todo.text}
                    className="mt-[3px] h-4 w-4 shrink-0 rounded-[5px] border-[1.5px] border-stone-300"
                  />
                  <span
                    className={`font-note text-[15px] leading-snug ${
                      todo.done ? "text-stone-400 line-through" : "text-stone-800"
                    }`}
                  >
                    {todo.text}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section id="formula" aria-label="Math">
            <SectionHeading>Math</SectionHeading>
            <div className="mt-2 rounded-xl border border-border-default bg-canvas-raised p-4">
              <LatexRender html={renderKatex(FORMULA_SOURCE)} source={FORMULA_SOURCE} />
            </div>
          </section>

          <section id="diagram" aria-label="Diagram">
            <SectionHeading>Diagram</SectionHeading>
            <div className="mt-2 rounded-xl border border-border-default bg-canvas-raised p-4">
              <MermaidRender source={DIAGRAM_SOURCE} />
            </div>
          </section>

          <section id="chart" aria-label="Chart">
            <SectionHeading>Chart</SectionHeading>
            <div className="mt-2 rounded-xl border border-border-default bg-canvas-raised p-4">
              <ChartRender points={CHART_POINTS} />
            </div>
          </section>

          <section id="flashcard" aria-label="Flashcards">
            <SectionHeading>Flashcards</SectionHeading>
            <dl className="mt-3 space-y-3">
              {FLASHCARDS.map((card) => (
                <div
                  key={card.front}
                  className="rounded-xl border border-border-default bg-canvas-raised px-4 py-3"
                >
                  <dt className="font-note text-[15px] font-medium text-stone-900">
                    {card.front}
                  </dt>
                  <dd className="mt-1 font-note text-[15px] leading-snug text-stone-700">
                    {card.back}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </main>
  );
}
