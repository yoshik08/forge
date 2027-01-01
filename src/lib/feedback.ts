import { useForge } from '../store/store';

/** Chimes are synthesised, so there is no audio asset to license or download. */
let audio: AudioContext | null = null;
type Chime = 'set' | 'rest' | 'clear' | 'pr' | 'level';
const NOTES: Record<Chime, [freq: number, at: number, len: number][]> = {
  set: [[880, 0, 0.09], [1318, 0.07, 0.14]],
  rest: [[659, 0, 0.12], [659, 0.18, 0.12], [988, 0.36, 0.3]],
  clear: [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1046, 0.36, 0.5]],
  pr: [[988, 0, 0.1], [1318, 0.1, 0.1], [1760, 0.2, 0.45]],
  level: [[392, 0, 0.5], [523, 0.16, 0.5], [784, 0.32, 0.6], [1175, 0.5, 0.9]],
};
export function chime(kind: Chime): void {
  if (!useForge.getState().settings.sound) return;
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const t0 = audio.currentTime;
    for (const [f, at, len] of NOTES[kind]) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + at);
      g.gain.linearRampToValueAtTime(0.16, t0 + at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      o.connect(g).connect(audio.destination);
      o.start(t0 + at);
      o.stop(t0 + at + len + 0.02);
    }
  } catch { /* no audio output on this device */ }
}
export function buzz(pattern: number | number[] = 12): void {
  if (useForge.getState().settings.haptics && 'vibrate' in navigator) navigator.vibrate(pattern);
}
