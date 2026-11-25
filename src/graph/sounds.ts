// Interface sounds, generated with Web Audio (no audio files, so the CSP needs nothing new).
// Short, quiet tones, made for this site (see docs/sounds.md). Silent while muted, silent until the reader's first
// gesture (browsers require one before audio may start), and never an error when audio is unavailable.
import { pagePreferences } from "./preferences.ts";

export const SOUND_NAMES = ["type", "select", "move", "close", "toggle", "copied"] as const;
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
  type: [{ frequency: 1318.51, at: 0, length: 0.025, type: "triangle" }],
  select: [{ frequency: 523.25, at: 0, length: 0.09 }, { frequency: 783.99, at: 0.06, length: 0.12 }],
  move: [{ frequency: 659.25, at: 0, length: 0.05, type: "triangle" }, { frequency: 739.99, at: 0.04, length: 0.07, type: "triangle" }],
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
  /** Call from the reader's first gesture: sounds are silent before it. Also sets the audio up inside that gesture. */
  unlock(): void;
  play(name: SoundName): void;
}

export function createSoundPlayer(options: { isMuted(): boolean; createContext(): AudioContextLike | null }): SoundPlayer {
  let context: AudioContextLike | null = null;
  let unlocked = false;

  /** The audio context, made on first need and woken if the browser left it suspended. */
  const ready = () => {
    context ??= options.createContext();
    if (context?.state === "suspended") void context.resume().catch(() => {});
    return context;
  };

  return {
    unlock() {
      unlocked = true;
      if (options.isMuted()) return;
      try {
        ready();
      } catch {
        // No audio: nothing to set up.
      }
    },
    play(name) {
      if (!unlocked || options.isMuted()) return;
      try {
        if (!ready()) return;
        if (!context) return;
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

/** The page's sounds. They stay silent until the reader's first press, tap or key, which sets the audio up. */
export const sounds = createSoundPlayer({
  isMuted: () => pagePreferences().get().muted,
  createContext: () => (typeof AudioContext === "undefined" ? null : (new AudioContext() as unknown as AudioContextLike)),
});

if (typeof window !== "undefined") {
  const gestures = ["pointerdown", "keydown", "touchstart"] as const;
  const unlock = () => {
    for (const gesture of gestures) removeEventListener(gesture, unlock, true);
    sounds.unlock();
  };
  // Capturing, so the very first click or key press already counts and can be heard.
  for (const gesture of gestures) addEventListener(gesture, unlock, { capture: true, passive: true });
}
