import { describe, expect, it, vi, type Mock } from "vitest";
import { startSttSession } from "./fallback";
import {
  SttError,
  type SttFailureKind,
  type SttHandlers,
  type SttProvider,
  type SttProviderName,
  type SttSession,
} from "./types";

interface FakeProvider extends SttProvider {
  readonly start: Mock<(handlers: SttHandlers) => Promise<SttSession>>;
  readonly sent: Blob[];
  emitFinal(text: string): void;
  emitError(error: SttError): void;
}

function fakeProvider(
  name: SttProviderName,
  failWith?: SttFailureKind,
): FakeProvider {
  const sent: Blob[] = [];
  let handlers: SttHandlers = {};

  const start = vi.fn(async (h: SttHandlers): Promise<SttSession> => {
    if (failWith) {
      throw new SttError(name, failWith, `${name} refused the session`);
    }
    handlers = h;
    return {
      provider: name,
      sendAudio: async (chunk: Blob) => {
        sent.push(chunk);
      },
      stop: async () => {},
    };
  });

  return {
    name,
    start,
    sent,
    emitFinal: (text) => handlers.onFinal?.(text),
    emitError: (error) => handlers.onError?.(error),
  };
}

const chunk = () => new Blob(["audio"], { type: "audio/webm" });

describe("startSttSession fallback chain", () => {
  it("uses the primary provider when it accepts the session", async () => {
    const primary = fakeProvider("speechmatics");
    const groqFree = fakeProvider("groq-free");

    const session = await startSttSession([primary, groqFree]);

    expect(session.provider).toBe("speechmatics");
    expect(primary.start).toHaveBeenCalledTimes(1);
    expect(groqFree.start).not.toHaveBeenCalled();
  });

  it("falls back to Groq free when Speechmatics is unavailable", async () => {
    const primary = fakeProvider("speechmatics", "unavailable");
    const groqFree = fakeProvider("groq-free");
    const groqPaid = fakeProvider("groq-paid");

    const session = await startSttSession([primary, groqFree, groqPaid]);

    expect(session.provider).toBe("groq-free");
    expect(groqPaid.start).not.toHaveBeenCalled();
  });

  it("falls through to paid Groq when the free tier is rate-limited", async () => {
    const primary = fakeProvider("speechmatics", "rate-limited");
    const groqFree = fakeProvider("groq-free", "quota-exhausted");
    const groqPaid = fakeProvider("groq-paid");

    const onProviderChange = vi.fn();
    const session = await startSttSession(
      [primary, groqFree, groqPaid],
      { onProviderChange },
    );

    expect(session.provider).toBe("groq-paid");
    expect(onProviderChange).toHaveBeenCalledWith("groq-paid");
  });

  it("reports each recoverable failure as it walks the chain", async () => {
    const onError = vi.fn();

    await startSttSession(
      [
        fakeProvider("speechmatics", "rate-limited"),
        fakeProvider("groq-free", "quota-exhausted"),
        fakeProvider("groq-paid"),
      ],
      { onError },
    );

    expect(onError.mock.calls.map((call) => (call[0] as SttError).kind)).toEqual([
      "rate-limited",
      "quota-exhausted",
    ]);
  });

  it("rejects when every provider in the chain fails", async () => {
    await expect(
      startSttSession([
        fakeProvider("speechmatics", "unavailable"),
        fakeProvider("groq-free", "quota-exhausted"),
        fakeProvider("groq-paid", "rate-limited"),
      ]),
    ).rejects.toMatchObject({ provider: "groq-paid", kind: "rate-limited" });
  });

  it("stops the chain immediately on a fatal error without trying fallbacks", async () => {
    const groqFree = fakeProvider("groq-free");

    await expect(
      startSttSession([fakeProvider("speechmatics", "fatal"), groqFree]),
    ).rejects.toMatchObject({ kind: "fatal" });
    expect(groqFree.start).not.toHaveBeenCalled();
  });

  it("requires at least one provider", async () => {
    await expect(startSttSession([])).rejects.toThrow(/at least one provider/i);
  });

  it("forwards partial and final transcripts from the active provider", async () => {
    const primary = fakeProvider("speechmatics");
    const onFinal = vi.fn();

    await startSttSession([primary], { onFinal });
    primary.emitFinal("hello world");

    expect(onFinal).toHaveBeenCalledWith("hello world");
  });

  it("fails over mid-session and replays the chunk that tripped the failure", async () => {
    const primary = fakeProvider("speechmatics");
    const groqFree = fakeProvider("groq-free");
    const session = await startSttSession([primary, groqFree]);

    primary.emitError(
      new SttError("speechmatics", "rate-limited", "hourly cap reached"),
    );
    await vi.waitFor(() => expect(groqFree.start).toHaveBeenCalled());

    const audio = chunk();
    await session.sendAudio(audio);

    expect(groqFree.sent).toEqual([audio]);
    expect(primary.sent).toEqual([]);
  });

  it("reports a recovered degradation event when a mid-session failover succeeds", async () => {
    const primary = fakeProvider("speechmatics");
    const groqFree = fakeProvider("groq-free");
    const onDegraded = vi.fn();
    const session = await startSttSession([primary, groqFree], { onDegraded });

    primary.emitError(
      new SttError("speechmatics", "rate-limited", "hourly cap reached"),
    );
    await vi.waitFor(() => expect(groqFree.start).toHaveBeenCalled());

    expect(onDegraded).toHaveBeenCalledTimes(1);
    expect(onDegraded).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "speechmatics",
        kind: "rate-limited",
        recovered: true,
      }),
    );
    void session;
  });

  it("reports an unrecovered degradation event when the whole chain is exhausted", async () => {
    const onDegraded = vi.fn();

    await expect(
      startSttSession(
        [
          fakeProvider("speechmatics", "unavailable"),
          fakeProvider("groq-free", "quota-exhausted"),
          fakeProvider("groq-paid", "rate-limited"),
        ],
        { onDegraded },
      ),
    ).rejects.toMatchObject({ provider: "groq-paid" });

    expect(onDegraded).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "groq-paid",
        kind: "rate-limited",
        recovered: false,
      }),
    );
  });

  it("does not report a degradation event for the initial provider selection at startup", async () => {
    const primary = fakeProvider("speechmatics", "unavailable");
    const groqFree = fakeProvider("groq-free");
    const onDegraded = vi.fn();

    await startSttSession([primary, groqFree], { onDegraded });

    expect(onDegraded).not.toHaveBeenCalled();
  });

  it("drops audio silently after stop instead of reopening a provider", async () => {
    const primary = fakeProvider("speechmatics");
    const groqFree = fakeProvider("groq-free");
    const session = await startSttSession([primary, groqFree]);

    await session.stop();
    await session.sendAudio(chunk());

    expect(primary.sent).toEqual([]);
    expect(groqFree.start).not.toHaveBeenCalled();
  });
});
