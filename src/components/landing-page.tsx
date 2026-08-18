import { WaitlistForm } from "@/components/waitlist-form";
import { Logo } from "@/components/logo";
import { Reveal } from "@/components/reveal";
import { IconArrowRight, IconLeaf } from "@/components/icons";

function Header() {
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
      <Logo />
      <div className="flex items-center gap-2 sm:gap-5">
        <a
          href="/sign-up"
          className="inline-flex items-center rounded-full px-3.5 py-1.5 text-sm font-medium text-stone-600 transition-colors duration-200 ease-out hover:text-sage-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sage-600"
        >
          Log in
        </a>
        <a
          href="#waitlist"
          className="group inline-flex items-center gap-1.5 rounded-full text-sm font-medium text-stone-600 transition-colors duration-200 ease-out hover:text-sage-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sage-600"
        >
          Join the waitlist
          <IconArrowRight className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
        </a>
      </div>
    </header>
  );
}

/**
 * The hero's authored moment: a voice, drawn as a line. The waveform
 * draws itself left to right once, then rests.
 */
function VoiceLine() {
  const bars = [
    10, 18, 14, 26, 40, 58, 44, 66, 52, 78, 60, 88, 72, 94, 80, 62, 90, 68,
    76, 54, 64, 46, 56, 38, 48, 30, 40, 24, 30, 18, 22, 12, 16, 9,
  ];
  return (
    <svg
      viewBox="0 0 340 100"
      preserveAspectRatio="none"
      aria-hidden
      className="mx-auto mt-16 h-16 w-full max-w-lg text-sage-400/80 md:h-20"
      style={{
        strokeDasharray: 600,
        strokeDashoffset: 600,
        // One-shot draw; reduced-motion users get the resting line because
        // the media query below kills the animation.
        animation: "folia-draw 1.6s var(--ease-out-expo) 0.3s forwards",
      }}
    >
      <line
        x1="0"
        y1="50"
        x2="340"
        y2="50"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.35"
      />
      {bars.map((height, index) => (
        <line
          key={index}
          x1={index * 10 + 5}
          y1={50 - height / 2}
          x2={index * 10 + 5}
          y2={50 + height / 2}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 h-[36rem] bg-[radial-gradient(60%_60%_at_50%_40%,var(--color-sage-100)_0%,transparent_70%)] opacity-80"
      />
      <div className="relative mx-auto max-w-3xl px-6 pt-16 pb-8 text-center sm:pt-24">
        <h1 className="folia-rise font-serif text-5xl leading-[1.05] tracking-[-0.02em] text-stone-900 sm:text-7xl">
          You talk.{" "}
          <em className="text-sage-700 italic">Folia writes.</em>
        </h1>
        <p className="folia-rise folia-rise-1 mx-auto mt-6 max-w-xl text-lg leading-relaxed text-stone-600">
          A voice notes app that hands back something worth reading — structured,
          formatted, and yours.
        </p>
        <div
          id="waitlist"
          className="folia-rise folia-rise-2 mx-auto mt-10 max-w-xl scroll-mt-24"
        >
          <WaitlistForm />
        </div>
      </div>
      <VoiceLine />
    </section>
  );
}

const LOOP = [
  {
    title: "Talk",
    body: "Hit record and think out loud. Lectures, meetings, the shower-thought you'd lose by noon.",
  },
  {
    title: "Folia listens",
    body: "Accurate transcription, then a pass that finds the structure hiding in how you actually speak.",
  },
  {
    title: "Keep the note",
    body: "A clean document — headings, formulas, diagrams, action items — not a wall of text.",
  },
];

function HowItWorks() {
  return (
    <Reveal>
      <section className="mx-auto w-full max-w-5xl px-6 py-20">
        <h2 className="font-serif text-3xl text-stone-900 sm:text-4xl">
          One loop, start to finish
        </h2>
        <ol className="folia-stagger mt-10 grid gap-10 sm:grid-cols-3 sm:gap-6">
          {LOOP.map((step, index) => (
            <li key={step.title} className="relative">
            {index < LOOP.length - 1 && (
              <span
                aria-hidden
                className="absolute top-3 hidden h-px w-6 bg-sage-300 sm:-right-5 sm:block"
              />
            )}
            <div className="flex items-center gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-sage-300 bg-canvas-raised">
                <span className="h-1.5 w-1.5 rounded-full bg-sage-500" />
              </span>
              <h3 className="text-lg font-medium tracking-[-0.01em] text-stone-900">
                {step.title}
              </h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-stone-600 sm:pl-9">
              {step.body}
            </p>
          </li>
          ))}
        </ol>
      </section>
    </Reveal>
  );
}

function ShowcaseCard({
  label,
  quote,
  children,
}: {
  label: string;
  quote: string;
  children: React.ReactNode;
}) {
  return (
    <figure className="flex flex-col rounded-2xl border border-border-default bg-canvas-raised p-6 shadow-[0_1px_2px_rgba(28,25,23,0.04),0_8px_24px_-16px_rgba(28,25,23,0.12)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_2px_4px_rgba(28,25,23,0.04),0_16px_32px_-16px_rgba(28,25,23,0.18)]">
      <figcaption className="text-xs font-medium tracking-[0.14em] text-sage-700 uppercase">
        {label}
      </figcaption>
      <p className="mt-3 text-sm leading-relaxed text-stone-500 italic">
        &ldquo;{quote}&rdquo;
      </p>
      <div className="mt-5 flex flex-1 items-center">{children}</div>
    </figure>
  );
}

/** Draft → Review → Publish, drawn as geometry: boxes and arrows, not text. */
function FlowDiagram() {
  return (
    <svg
      viewBox="0 0 240 44"
      aria-hidden
      className="w-full text-sage-800"
      role="img"
    >
      <title>Draft, then review, then publish — or back to draft</title>
      <g strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <rect x="1" y="10" width="58" height="24" rx="8" className="fill-white stroke-sage-300" />
        <rect x="91" y="10" width="58" height="24" rx="8" className="fill-white stroke-sage-300" />
        <rect x="181" y="10" width="58" height="24" rx="8" className="fill-sage-700 stroke-sage-700" />
        <path d="M62 22h24M80 18l6 4-6 4" stroke="currentColor" className="text-sage-400" />
        <path d="M152 22h24M170 18l6 4-6 4" stroke="currentColor" className="text-sage-400" />
        <path
          d="M120 38v-4m0 0c0 4-28 4-56 4M68 34l-6 2 4 5"
          stroke="currentColor"
          className="text-sage-400"
          strokeDasharray="3 3"
        />
      </g>
      <g fontSize="10" className="fill-stone-700 font-sans" textAnchor="middle">
        <text x="30" y="25">Draft</text>
        <text x="120" y="25">Review</text>
      </g>
      <g fontSize="10" className="fill-white font-sans" textAnchor="middle">
        <text x="210" y="25">Publish</text>
      </g>
    </svg>
  );
}

function TodoLine({ text }: { text: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <span
        aria-hidden
        className="mt-[3px] grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border border-sage-400"
      />
      <span className="text-sm leading-snug text-stone-800">{text}</span>
    </li>
  );
}

function Showcase() {
  return (
    <Reveal>
      <section className="mx-auto w-full max-w-5xl px-6 py-20">
        <h2 className="font-serif text-3xl text-stone-900 sm:text-4xl">
          Notes that keep their shape
        </h2>
        <p className="mt-3 max-w-xl text-stone-600">
          Say a formula and get a formula. Describe a process and get a diagram.
        </p>

        <div className="folia-stagger mt-10 grid gap-6 md:grid-cols-3">
        <ShowcaseCard
          label="Math"
          quote="…so the variance is the expectation of x minus mu, squared."
        >
          <p className="w-full rounded-xl bg-sage-50 px-4 py-4 text-center font-note text-xl text-sage-900 italic">
            Var(X) = E[(X − μ)²]
          </p>
        </ShowcaseCard>

        <ShowcaseCard
          label="Diagrams"
          quote="Draft goes to review, then either publish or back to draft."
        >
          <FlowDiagram />
        </ShowcaseCard>

        <ShowcaseCard
          label="To-dos"
          quote="I need to email Priya and book the room before Friday."
        >
          <ul className="w-full space-y-2.5 rounded-xl bg-sage-50 px-4 py-4">
            <TodoLine text="Email Priya" />
            <TodoLine text="Book the room — by Friday" />
          </ul>
        </ShowcaseCard>
      </div>
      </section>
    </Reveal>
  );
}

function ClosingCta() {
  return (
    <Reveal>
      <section className="relative overflow-hidden border-t border-border-default">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_0%,var(--color-sage-50)_100%)]"
      />
      <div className="relative mx-auto max-w-2xl px-6 py-24 text-center">
        <IconLeaf className="folia-float mx-auto h-5 w-5 text-sage-500" />
        <h2 className="mt-4 font-serif text-4xl tracking-[-0.02em] text-stone-900 sm:text-5xl">
          Be there when it opens.
        </h2>
        <p className="mt-4 text-stone-600">
          We&rsquo;re letting people in a few at a time. Leave your email and
          we&rsquo;ll come find you.
        </p>
        <div className="mx-auto mt-8 max-w-lg">
          <WaitlistForm />
        </div>
      </div>
      </section>
    </Reveal>
  );
}

export function LandingPage() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <Hero />
        <HowItWorks />
        <Showcase />
        <ClosingCta />
      </main>
      <footer className="border-t border-border-default px-6 py-8 text-center text-sm text-stone-500">
        © {new Date().getFullYear()} Folia
      </footer>
    </>
  );
}
