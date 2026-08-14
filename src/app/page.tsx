import { WaitlistForm } from "@/components/waitlist-form";

const STEPS = [
  {
    number: "01",
    title: "Talk",
    body: "Hit record and think out loud. Lectures, meetings, the shower-thought you'll lose by noon.",
  },
  {
    number: "02",
    title: "Folia listens",
    body: "Accurate transcription, then a pass that finds the structure hiding in how you actually speak.",
  },
  {
    number: "03",
    title: "Keep the note",
    body: "You get a clean document — headings, formulas, diagrams, action items — not a wall of text.",
  },
];

function Header() {
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
      <span className="font-serif text-2xl text-sage-900">Folia</span>
      <a
        href="#waitlist"
        className="text-sm text-stone-600 transition hover:text-sage-700"
      >
        Join the waitlist
      </a>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 h-[36rem] bg-[radial-gradient(60%_60%_at_50%_40%,var(--color-sage-100)_0%,transparent_70%)] opacity-80"
      />
      <div className="relative mx-auto max-w-3xl px-6 pt-16 pb-24 text-center sm:pt-24">
        <p className="mb-6 inline-flex rounded-full border border-sage-200 bg-white/70 px-3 py-1 text-xs tracking-wide text-sage-700 uppercase">
          Private beta
        </p>
        <h1 className="font-serif text-5xl leading-[1.05] text-stone-900 sm:text-7xl">
          You talk.{" "}
          <em className="text-sage-700 italic">Folia writes.</em>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-stone-600">
          A voice notes app that hands back something worth reading — structured,
          formatted, and yours.
        </p>
        <div id="waitlist" className="mx-auto mt-10 max-w-xl scroll-mt-24">
          <WaitlistForm />
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-20">
      <h2 className="font-serif text-3xl text-stone-900 sm:text-4xl">
        How it works
      </h2>
      <ol className="mt-10 grid gap-6 sm:grid-cols-3">
        {STEPS.map((step) => (
          <li
            key={step.number}
            className="rounded-2xl border border-stone-200/80 bg-canvas-raised p-6 shadow-sm"
          >
            <span className="font-serif text-sm text-sage-500">
              {step.number}
            </span>
            <h3 className="mt-2 text-lg font-medium text-stone-900">
              {step.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              {step.body}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ShowcaseCard({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <figure className="rounded-2xl border border-stone-200/80 bg-canvas-raised p-6 shadow-sm">
      <figcaption className="text-xs tracking-wide text-sage-700 uppercase">
        {label}
      </figcaption>
      <div className="mt-4 font-note text-stone-800">{children}</div>
    </figure>
  );
}

function Showcase() {
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-20">
      <h2 className="font-serif text-3xl text-stone-900 sm:text-4xl">
        Notes that keep their shape
      </h2>
      <p className="mt-3 max-w-xl text-stone-600">
        Say a formula and get a formula. Describe a process and get a diagram.
      </p>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        <ShowcaseCard label="Math">
          <p className="text-sm text-stone-500">
            &ldquo;…so the variance is the expectation of x minus mu, squared.&rdquo;
          </p>
          <p className="mt-4 rounded-lg bg-sage-50 px-4 py-3 text-center text-lg text-sage-900 italic">
            Var(X) = E[(X − μ)²]
          </p>
        </ShowcaseCard>

        <ShowcaseCard label="Diagrams">
          <p className="text-sm text-stone-500">
            &ldquo;Draft goes to review, then either publish or back to draft.&rdquo;
          </p>
          <div className="mt-4 flex flex-col items-center gap-2 rounded-lg bg-sage-50 px-4 py-3 text-sm text-sage-900">
            <span className="rounded border border-sage-200 bg-white px-3 py-1">
              Draft
            </span>
            <span className="text-sage-400">↓</span>
            <span className="rounded border border-sage-200 bg-white px-3 py-1">
              Review
            </span>
            <span className="text-sage-400">↓</span>
            <span className="rounded border border-sage-200 bg-white px-3 py-1">
              Publish
            </span>
          </div>
        </ShowcaseCard>

        <ShowcaseCard label="To-dos">
          <p className="text-sm text-stone-500">
            &ldquo;I need to email Priya and book the room before Friday.&rdquo;
          </p>
          <ul className="mt-4 space-y-2 rounded-lg bg-sage-50 px-4 py-3 text-sm text-sage-900">
            <li className="flex gap-2">
              <span className="text-sage-500">☐</span> Email Priya
            </li>
            <li className="flex gap-2">
              <span className="text-sage-500">☐</span> Book the room — by Friday
            </li>
          </ul>
        </ShowcaseCard>
      </div>
    </section>
  );
}

function ClosingCta() {
  return (
    <section className="relative overflow-hidden border-t border-stone-200/70">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_0%,var(--color-sage-50)_100%)]"
      />
      <div className="relative mx-auto max-w-2xl px-6 py-24 text-center">
        <h2 className="font-serif text-4xl text-stone-900 sm:text-5xl">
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
  );
}

export default function Home() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <Hero />
        <HowItWorks />
        <Showcase />
        <ClosingCta />
      </main>
      <footer className="border-t border-stone-200/70 px-6 py-8 text-center text-sm text-stone-500">
        © {new Date().getFullYear()} Folia
      </footer>
    </>
  );
}
