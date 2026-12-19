/**
 * Lightweight Web Audio API sound effects engine (Google-Meet-style gentle chimes).
 * Zero external audio assets needed; respects user mute toggle in localStorage.
 */

const STORAGE_KEY = 'classmate_sfx_enabled';

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

function playTone(
  freq: number,
  duration: number,
  delay = 0,
  volume = 0.08,
  type: OscillatorType = 'sine'
) {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sounds = {
  /** Ascending two-note Google Meet join chime */
  join() {
    playTone(523.25, 0.18, 0, 0.07, 'sine'); // C5
    playTone(659.25, 0.24, 0.09, 0.08, 'sine'); // E5
  },

  /** Gentle descending leave chime */
  leave() {
    playTone(659.25, 0.16, 0, 0.06, 'sine'); // E5
    playTone(523.25, 0.22, 0.09, 0.06, 'sine'); // C5
  },

  /** Friendly raise-hand double ping */
  handRaise() {
    playTone(783.99, 0.14, 0, 0.065, 'triangle'); // G5
    playTone(987.77, 0.22, 0.08, 0.07, 'triangle'); // B5
  },

  /** Soft chat notification pop */
  chat() {
    playTone(880, 0.1, 0, 0.045, 'sine'); // A5
  },

  /** Warm three-note announcement bell */
  announcement() {
    playTone(659.25, 0.16, 0, 0.075, 'triangle'); // E5
    playTone(783.99, 0.16, 0.1, 0.075, 'triangle'); // G5
    playTone(1046.5, 0.28, 0.2, 0.08, 'sine'); // C6
  },

  /** Crisp sparkle when teacher shares Python code */
  codeShared() {
    playTone(698.46, 0.12, 0, 0.06, 'sine'); // F5
    playTone(880, 0.2, 0.08, 0.065, 'sine'); // A5
  },

  /** Subtle click for mic / camera / whiteboard toggle */
  toggle(on: boolean) {
    playTone(on ? 587.33 : 440, 0.07, 0, 0.04, 'sine');
  },

  /** Gentle completion tone when Python finishes running */
  runComplete(ok: boolean) {
    if (ok) {
      playTone(659.25, 0.1, 0, 0.04, 'sine');
      playTone(783.99, 0.14, 0.06, 0.045, 'sine');
    } else {
      playTone(349.23, 0.14, 0, 0.045, 'triangle');
    }
  },
};
