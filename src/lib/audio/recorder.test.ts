import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { peakAmplitude, startRecorder } from "./recorder";

function buffer(peakOffset: number): Uint8Array {
  const data = new Uint8Array(8).fill(128);
  data[0] = 128 + peakOffset;
  return data;
}

describe("peakAmplitude", () => {
  it("gates out near-silent input (idle mic hiss)", () => {
    expect(peakAmplitude(buffer(0))).toBe(0);
    expect(peakAmplitude(buffer(2))).toBe(0);
  });

  it("scales moderate input above the noise floor with gain applied", () => {
    // peak 20/128 * 1.8 ≈ 0.281
    expect(peakAmplitude(buffer(20))).toBeCloseTo((20 * 1.8) / 128, 5);
  });

  it("clamps loud input at 1", () => {
    expect(peakAmplitude(buffer(127))).toBe(1);
    expect(peakAmplitude(buffer(80))).toBe(1);
  });
});

class FakeTrack {
  stop = vi.fn();
}

class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = [];
  static isTypeSupported = () => true;

  state: "inactive" | "recording" = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(_stream: unknown, _options?: { mimeType?: string }) {
    FakeMediaRecorder.instances.push(this);
  }

  start() {
    this.state = "recording";
  }

  // Synchronously mirrors real MediaRecorder.stop(): flush a final
  // ondataavailable, then fire onstop.
  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["chunk"]) });
    this.onstop?.();
  }
}

function installBrowserFakes() {
  FakeMediaRecorder.instances = [];
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
  vi.stubGlobal("navigator", {
    mediaDevices: {
      getUserMedia: vi.fn().mockResolvedValue({
        getTracks: () => [new FakeTrack(), new FakeTrack()],
      }),
    },
  });
}

describe("startRecorder", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    installBrowserFakes();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("restarts the recorder at each boundary so every chunk is a standalone recording", async () => {
    const onChunk = vi.fn();

    await startRecorder({ onChunk, timesliceMs: 1000 });

    expect(FakeMediaRecorder.instances).toHaveLength(1);
    expect(FakeMediaRecorder.instances[0].state).toBe("recording");

    await vi.advanceTimersByTimeAsync(1000);

    // The first segment stopped (emitting one chunk) and a fresh instance
    // started for the next segment.
    expect(onChunk).toHaveBeenCalledTimes(1);
    expect(FakeMediaRecorder.instances).toHaveLength(2);
    expect(FakeMediaRecorder.instances[0].state).toBe("inactive");
    expect(FakeMediaRecorder.instances[1].state).toBe("recording");

    await vi.advanceTimersByTimeAsync(1000);

    expect(onChunk).toHaveBeenCalledTimes(2);
    expect(FakeMediaRecorder.instances).toHaveLength(3);
  });

  it("emits the trailing partial segment on stop() instead of dropping it", async () => {
    const onChunk = vi.fn();

    const recorder = await startRecorder({ onChunk, timesliceMs: 1000 });

    // Stop mid-segment, well before the next boundary would fire.
    await vi.advanceTimersByTimeAsync(400);
    await recorder.stop();

    expect(onChunk).toHaveBeenCalledTimes(1);
    expect(FakeMediaRecorder.instances).toHaveLength(1);
  });

  it("does not start a new segment after stop() has been called", async () => {
    const onChunk = vi.fn();

    const recorder = await startRecorder({ onChunk, timesliceMs: 1000 });
    await recorder.stop();

    expect(FakeMediaRecorder.instances).toHaveLength(1);

    // If a boundary timer were still pending it would have restarted here.
    await vi.advanceTimersByTimeAsync(5000);
    expect(FakeMediaRecorder.instances).toHaveLength(1);
  });

  it("stops all media stream tracks on stop()", async () => {
    const tracks = [new FakeTrack(), new FakeTrack()];
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => tracks });
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });

    const recorder = await startRecorder({ onChunk: vi.fn() });
    await recorder.stop();

    for (const track of tracks) {
      expect(track.stop).toHaveBeenCalled();
    }
  });

  it("is a no-op if stop() is called twice", async () => {
    const recorder = await startRecorder({ onChunk: vi.fn() });

    await recorder.stop();
    await expect(recorder.stop()).resolves.toBeUndefined();
  });
});
