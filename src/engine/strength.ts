import { getEx } from './catalog';
import { addDays } from './dates';
import { effectiveKg, epley } from './overload';
import type { Bests } from './records';
import { MUSCLES, type BodyStats, type Exercise, type Muscle, type Session, type SetLog } from './types';
import { type PerMuscle, zero } from './volume';

export const DEFAULT_BODY_KG = 70;
/** Strength references are written for men; this scales them for women. */
export const FEMALE_STRENGTH = 0.7;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Estimated 1RM of a set, counting moved body weight. */
export const setE1rm = (e: Exercise, s: Pick<SetLog, 'kg' | 'reps'>, body: number): number => (e.sec || e.assist ? 0 : epley(effectiveKg(e, s.kg, body), s.reps, e.bw ? 30 : 20));
/** 0..1: how close a set comes to the lift's strength reference. */
export const strengthMark = (e: Exercise, s: Pick<SetLog, 'kg' | 'reps'>, b: BodyStats): number => {
  if (!e.ref) return 0;
  const kg = b.kg ?? DEFAULT_BODY_KG;
  return clamp(setE1rm(e, s, kg) / (e.ref * kg * (b.sex === 'female' ? FEMALE_STRENGTH : 1)));
};

/** Best mark per muscle from the last 56 days and from PRs typed in by hand. Only drives the size of the 3D figure. */
export function muscleStrength(history: readonly Session[], bests: Bests, today: string, body: BodyStats): PerMuscle {
  const t = zero(), from = addDays(today, -55);
  const add = (s: Pick<SetLog, 'ex' | 'kg' | 'reps'>) => {
    const e = getEx(s.ex), mark = strengthMark(e, s, body);
    for (const m of MUSCLES) if (e.credit[m] === 1) t[m] = Math.max(t[m], m === e.primary ? mark : mark * 0.9);
  };
  for (const s of history) if (s.date >= from) s.items.forEach((i) => i.sets.forEach(add));
  Object.values(bests).forEach(add);
  return t;
}

export type Recovery = 'ready' | 'recovering' | 'tired';
/** Sets from the last 72 hours, each fading in a straight line to zero. */
export function fatigueLoad(history: readonly Session[], now: number): PerMuscle {
  const t = zero(), span = 72 * 3_600_000;
  for (const s of history) for (const i of s.items) for (const x of i.sets) {
    const left = 1 - (now - x.at) / span;
    if (left <= 0 || left > 1) continue;
    const c = getEx(x.ex).credit;
    for (const m of MUSCLES) t[m] += (c[m] ?? 0) * left;
  }
  return t;
}
export const recoveryOf = (load: number): Recovery => (load >= 2.5 ? 'tired' : load >= 0.5 ? 'recovering' : 'ready');
/** The last day a muscle got direct work. */
export const lastTrained = (history: readonly Session[], m: Muscle): string | null =>
  history.reduce<string | null>((d, s) => ((!d || s.date > d) && s.items.some((i) => i.sets.some((x) => getEx(x.ex).credit[m] === 1)) ? s.date : d), null);
