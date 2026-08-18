"use client";

import { useId, useState, type FormEvent } from "react";
import { IconCheck } from "@/components/icons";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Status = "idle" | "submitting" | "success" | "error";

export function WaitlistForm() {
  const inputId = useId();
  const messageId = useId();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!EMAIL_PATTERN.test(email.trim())) {
      setStatus("error");
      setMessage("Please enter a valid email address.");
      return;
    }

    setStatus("submitting");
    setMessage("");

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setStatus("error");
        setMessage(
          (data as { error?: string } | null)?.error ??
            "Something went wrong. Please try again.",
        );
        return;
      }

      setStatus("success");
      setMessage("You're on the list. Check your inbox for a confirmation.");
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Couldn't reach the server. Please try again.");
    }
  }

  const isSubmitting = status === "submitting";

  if (status === "success") {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-sage-200 bg-sage-50/70 px-5 py-4 text-sage-900"
      >
        <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage-600" />
        <p className="font-medium">{message}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor={inputId} className="sr-only">
          Email address
        </label>
        <input
          id={inputId}
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={isSubmitting}
          aria-invalid={status === "error"}
          aria-describedby={status === "error" ? messageId : undefined}
          className="h-12 flex-1 rounded-xl border border-stone-300/80 bg-white/80 px-4 text-base text-stone-900 shadow-sm outline-none transition-[border-color,box-shadow] duration-200 ease-out placeholder:text-stone-400 focus:border-sage-500 focus:ring-2 focus:ring-sage-500/30 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isSubmitting}
          className="h-12 shrink-0 rounded-xl bg-gradient-to-b from-sage-600 to-sage-800 px-6 text-base font-medium text-white shadow-[0_1px_0_0_rgba(255,255,255,0.25)_inset,0_8px_20px_-6px_rgba(63,83,59,0.55)] transition-[transform,box-shadow,background] duration-200 ease-out hover:from-sage-700 hover:to-sage-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? "Joining…" : "Join the waitlist"}
        </button>
      </div>

      {status === "error" && message ? (
        <p
          id={messageId}
          role="alert"
          className="mt-3 text-sm text-red-700"
        >
          {message}
        </p>
      ) : null}

      <p className="mt-3 text-sm text-stone-500">
        No spam. One email when your spot opens up.
      </p>
    </form>
  );
}
