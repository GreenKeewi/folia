/** Chunk cadence: short enough to feel live, long enough that Whisper-style
 *  providers still get usable context per request. */
export const CHUNK_INTERVAL_MS = 4000;

/** Bars in the waveform visualisation. */
export const WAVEFORM_BARS = 48;

export interface AudioRecorder {
  stop(): Promise<void>;
  /** Normalised 0–1 amplitudes, newest last, for the waveform. */
  readLevels(): number[];
}

export interface RecorderOptions {
  onChunk: (chunk: Blob) => void;
  onError?: (error: unknown) => void;
  timesliceMs?: number;
  mimeType?: string;
}

/**
 * Wraps getUserMedia + MediaRecorder, emitting timesliced chunks and exposing a
 * rolling amplitude window for the waveform. All browser APIs are reached
 * through the global objects so tests can substitute fakes.
 */
export async function startRecorder(
  options: RecorderOptions,
): Promise<AudioRecorder> {
  const { onChunk, onError, timesliceMs = CHUNK_INTERVAL_MS } = options;

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = options.mimeType ?? pickMimeType();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

  recorder.ondataavailable = (event: BlobEvent) => {
    if (event.data && event.data.size > 0) onChunk(event.data);
  };
  recorder.onerror = (event: Event) => onError?.(event);

  const meter = createLevelMeter(stream);
  recorder.start(timesliceMs);

  let stopped = false;

  return {
    readLevels: () => meter.read(),
    stop() {
      if (stopped) return Promise.resolve();
      stopped = true;

      return new Promise<void>((resolve) => {
        const finish = () => {
          meter.dispose();
          for (const track of stream.getTracks()) track.stop();
          resolve();
        };

        if (recorder.state === "inactive") {
          finish();
          return;
        }
        recorder.onstop = finish;
        recorder.stop();
      });
    },
  };
}

function pickMimeType(): string | undefined {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  const isSupported = MediaRecorder.isTypeSupported?.bind(MediaRecorder);
  if (!isSupported) return undefined;
  return candidates.find((type) => isSupported(type));
}

interface LevelMeter {
  read(): number[];
  dispose(): void;
}

/** Falls back to a flat, silent window when Web Audio is unavailable (jsdom). */
function createLevelMeter(stream: MediaStream): LevelMeter {
  const AudioCtor =
    typeof window === "undefined"
      ? undefined
      : window.AudioContext ??
        (window as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;

  if (!AudioCtor) {
    return { read: () => new Array(WAVEFORM_BARS).fill(0), dispose: () => {} };
  }

  const context = new AudioCtor();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);

  const buffer = new Uint8Array(analyser.frequencyBinCount);
  const levels: number[] = new Array(WAVEFORM_BARS).fill(0);

  return {
    read() {
      analyser.getByteTimeDomainData(buffer);
      levels.shift();
      levels.push(peakAmplitude(buffer));
      return [...levels];
    },
    dispose() {
      void context.close();
    },
  };
}

/** Gain applied before clamping so normal speaking volume reads as visibly larger bars. */
const AMPLITUDE_GAIN = 1.8;

/** Peaks below this (out of 128) are treated as silence, so idle mic hiss doesn't jitter the bars. */
const NOISE_GATE = 3;

/** Byte time-domain data is centred on 128; distance from centre is amplitude. */
export function peakAmplitude(buffer: Uint8Array): number {
  let peak = 0;
  for (const sample of buffer) {
    peak = Math.max(peak, Math.abs(sample - 128));
  }
  if (peak < NOISE_GATE) return 0;
  return Math.min(1, (peak * AMPLITUDE_GAIN) / 128);
}
