import { useForge } from '../store/store';

let audio: AudioContext | null = null;
/** One soft tone when a rest ends. Synthesised, and off unless switched on in Settings. */
export function tone(): void {
  if (!useForge.getState().settings.sound) return;
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = 'sine';
    o.frequency.value = 440;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.55);
  } catch { /* no audio output on this device */ }
}
export function buzz(pattern: number | number[] = 10): void {
  if (useForge.getState().settings.haptics && 'vibrate' in navigator) navigator.vibrate(pattern);
}
