import type { FinalizedNote, FinalizeInput } from "./types";

export type RequestFinalization = (
  input: FinalizeInput,
) => Promise<FinalizedNote>;

const GENERIC_ERROR =
  "We couldn't finish this note. Your transcript is still here — try again.";

/** Browser-side caller for `POST /api/notes/finalize`. */
export const requestFinalization: RequestFinalization = async (input) => {
  let response: Response;
  try {
    response = await fetch("/api/notes/finalize", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    throw new Error(
      "We couldn't reach Folia to finish this note. Check your connection and try again.",
    );
  }

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : GENERIC_ERROR;
    throw new Error(message);
  }

  if (typeof body !== "object" || body === null || !("note" in body)) {
    throw new Error(GENERIC_ERROR);
  }

  return (body as { note: FinalizedNote }).note;
};
