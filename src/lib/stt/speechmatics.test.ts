import { describe, expect, it, vi } from "vitest";
import { createSpeechmaticsProvider } from "./speechmatics";

type Listener = (event: unknown) => void;

class FakeSocket {
  readyState = 0;
  binaryType = "";
  readonly sent: unknown[] = [];
  readonly closed = vi.fn();
  #listeners = new Map<string, Listener[]>();

  addEventListener(type: string, listener: Listener) {
    const existing = this.#listeners.get(type) ?? [];
    this.#listeners.set(type, [...existing, listener]);
  }

  send(data: unknown) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 3;
    this.closed();
  }

  emit(type: string, event?: unknown) {
    for (const listener of this.#listeners.get(type) ?? []) listener(event);
  }

  open() {
    this.readyState = 1;
    this.emit("open");
  }

  server(payload: unknown) {
    this.emit("message", { data: JSON.stringify(payload) } as MessageEvent);
  }

  /** Drives the handshake the provider waits on before resolving. */
  handshake() {
    this.open();
    this.server({ message: "RecognitionStarted" });
  }

  get startRecognition() {
    return JSON.parse(String(this.sent[0]));
  }
}

/** Lets provider.start() finish its async token fetch and attach socket listeners. */
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(overrides: { fetchToken?: () => Promise<never> } = {}) {
  const socket = new FakeSocket();
  const provider = createSpeechmaticsProvider({
    fetchToken:
      overrides.fetchToken ??
      (async () => ({ token: "temp key/1", url: "wss://rt.example/v2" })),
    createSocket: vi.fn(() => socket as unknown as WebSocket),
  });
  return { socket, provider };
}

describe("createSpeechmaticsProvider", () => {
  it("connects with the JWT as a query parameter and starts recognition with partials on", async () => {
    const socket = new FakeSocket();
    const createSocket = vi.fn(() => socket as unknown as WebSocket);
    const provider = createSpeechmaticsProvider({
      fetchToken: async () => ({ token: "temp key/1", url: "wss://rt.example/v2" }),
      createSocket,
    });

    const started = provider.start({});
    await tick();
    socket.handshake();
    await started;

    expect(createSocket).toHaveBeenCalledWith(
      "wss://rt.example/v2?jwt=temp%20key%2F1",
    );
    expect(socket.startRecognition).toMatchObject({
      message: "StartRecognition",
      transcription_config: { enable_partials: true, language: "en" },
    });
  });

  it("emits partial and final transcripts from server messages", async () => {
    const { socket, provider } = setup();
    const onPartial = vi.fn();
    const onFinal = vi.fn();

    const started = provider.start({ onPartial, onFinal });
    await tick();
    socket.handshake();
    await started;

    socket.server({
      message: "AddPartialTranscript",
      metadata: { transcript: "I need to" },
    });
    socket.server({
      message: "AddTranscript",
      metadata: { transcript: "I need to book a flight." },
    });

    expect(onPartial).toHaveBeenCalledWith("I need to");
    expect(onFinal).toHaveBeenCalledWith("I need to book a flight.");
  });

  it("rejects with an unavailable error when the token cannot be minted", async () => {
    const { provider } = setup({
      fetchToken: async () => {
        throw new Error("no credentials configured");
      },
    });

    await expect(provider.start({})).rejects.toMatchObject({
      provider: "speechmatics",
      kind: "unavailable",
    });
  });

  it("rejects as rate-limited when the server reports quota exceeded", async () => {
    const { socket, provider } = setup();
    const started = provider.start({});
    await tick();

    socket.open();
    socket.server({
      message: "Error",
      type: "quota_exceeded",
      reason: "free tier exhausted",
    });

    await expect(started).rejects.toMatchObject({ kind: "rate-limited" });
  });

  it("rejects when the socket closes before recognition starts", async () => {
    const { socket, provider } = setup();
    const started = provider.start({});
    await tick();

    socket.emit("close");

    await expect(started).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("sends audio chunks as binary frames", async () => {
    const { socket, provider } = setup();
    const started = provider.start({});
    await tick();
    socket.handshake();
    const session = await started;

    await session.sendAudio(new Blob(["audio"], { type: "audio/webm" }));

    expect(socket.sent.at(-1)).toBeInstanceOf(ArrayBuffer);
  });

  it("throws a recoverable error when sending on a closed socket", async () => {
    const { socket, provider } = setup();
    const started = provider.start({});
    await tick();
    socket.handshake();
    const session = await started;
    socket.readyState = 3;

    await expect(
      session.sendAudio(new Blob(["audio"])),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("sends EndOfStream on stop and waits for the final transcripts to flush", async () => {
    const { socket, provider } = setup();
    const started = provider.start({});
    await tick();
    socket.handshake();
    const session = await started;

    const stopped = session.stop();
    expect(JSON.parse(String(socket.sent.at(-1)))).toEqual({
      message: "EndOfStream",
    });

    socket.server({ message: "EndOfTranscript" });
    await stopped;

    expect(socket.closed).toHaveBeenCalled();
  });
});
