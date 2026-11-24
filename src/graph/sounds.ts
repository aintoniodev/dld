// Interface sounds, generated with Web Audio (no audio files, so the CSP needs nothing new).
// Short, quiet, low-pitched tones; silent while muted, and never an error when audio is unavailable.
import { pagePreferences } from "./preferences.ts";

export const SOUND_NAMES = ["open", "close", "toggle", "copied"] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

interface Tone {
  /** Hz. */
  frequency: number;
  /** Seconds after the sound starts. */
  at: number;
  /** Seconds. */
  length: number;
  type?: OscillatorType;
}

const TONES: Record<SoundName, readonly Tone[]> = {
  open: [{ frequency: 523.25, at: 0, length: 0.09 }, { frequency: 783.99, at: 0.06, length: 0.12 }],
  close: [{ frequency: 659.25, at: 0, length: 0.08 }, { frequency: 440, at: 0.06, length: 0.12 }],
  toggle: [{ frequency: 587.33, at: 0, length: 0.07, type: "triangle" }],
  copied: [{ frequency: 698.46, at: 0, length: 0.06 }, { frequency: 880, at: 0.05, length: 0.06 }, { frequency: 1046.5, at: 0.1, length: 0.1 }],
};

const PEAK_GAIN = 0.05;

/** The part of `AudioContext` the player uses, so tests can fake it. */
export interface AudioContextLike {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: unknown;
  resume(): Promise<void>;
  createGain(): {
    gain: {
      setValueAtTime(value: number, time: number): unknown;
      linearRampToValueAtTime(value: number, time: number): unknown;
      exponentialRampToValueAtTime(value: number, time: number): unknown;
    };
    connect(destination: unknown): void;
  };
  createOscillator(): {
    type: OscillatorType;
    frequency: { value: number };
    connect(destination: unknown): void;
    start(when?: number): void;
    stop(when?: number): void;
  };
}

export interface SoundPlayer {
  play(name: SoundName): void;
}

export function createSoundPlayer(options: { isMuted(): boolean; createContext(): AudioContextLike | null }): SoundPlayer {
  let context: AudioContextLike | null = null;

  return {
    play(name) {
      if (options.isMuted()) return;
      try {
        context ??= options.createContext();
        if (!context) return;
        if (context.state === "suspended") void context.resume().catch(() => {});
        const now = context.currentTime;
        for (const tone of TONES[name]) {
          const gain = context.createGain();
          const start = now + tone.at;
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(PEAK_GAIN, start + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.length);
          gain.connect(context.destination);
          const oscillator = context.createOscillator();
          oscillator.type = tone.type ?? "sine";
          oscillator.frequency.value = tone.frequency;
          oscillator.connect(gain);
          oscillator.start(start);
          oscillator.stop(start + tone.length + 0.02);
        }
      } catch {
        // No audio, or the browser refused it: the interface works the same without sound.
      }
    },
  };
}

/** The page's sounds. The audio context is created on the first sound, which always follows a click or key press. */
export const sounds = createSoundPlayer({
  isMuted: () => pagePreferences().get().muted,
  createContext: () => (typeof AudioContext === "undefined" ? null : (new AudioContext() as unknown as AudioContextLike)),
});
