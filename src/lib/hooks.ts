import { useEffect, useState, useSyncExternalStore } from 'react';
import { today } from '../engine/dates';

/** Re-renders on an interval only while `on` is true. */
export function useNow(on: boolean, ms = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [on, ms]);
  return now;
}

/** Keeps the screen on while `on` is true, where the browser allows it. */
export function useWakeLock(on: boolean): void {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null, live = true;
    const take = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').then((l) => { if (live) lock = l; else void l.release(); }, () => undefined); };
    take();
    document.addEventListener('visibilitychange', take);
    return () => { live = false; document.removeEventListener('visibilitychange', take); void lock?.release(); };
  }, [on]);
}

/** The current calendar day. Updates when the app comes back to the front after midnight. */
export function useToday(): string {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const check = () => setDay(today());
    const t = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); };
  }, []);
  return day;
}

const TABS = ['quest', 'hunter', 'gates', 'fuel', 'system'] as const;
export type Tab = (typeof TABS)[number];
const read = (): Tab => { const h = location.hash.slice(2) as Tab; return TABS.includes(h) ? h : 'quest'; };
const subscribe = (fn: () => void) => { addEventListener('hashchange', fn); return () => removeEventListener('hashchange', fn); };
export const useTab = () => useSyncExternalStore(subscribe, read);
export const goTab = (t: Tab) => { location.hash = `/${t}`; };

export const kgText = (kg: number) => (Number.isInteger(kg) ? String(kg) : kg.toFixed(kg * 10 % 1 ? 2 : 1));
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.max(0, Math.floor(seconds % 60))).padStart(2, '0')}`;
