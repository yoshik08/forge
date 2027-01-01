import { getEx } from './catalog';
import { addDays } from './dates';
import { MUSCLES, type Muscle, type Session } from './types';

export type PerMuscle = Record<Muscle, number>;
export const zero = (): PerMuscle => Object.fromEntries(MUSCLES.map((m) => [m, 0])) as PerMuscle;

/** Set credits actually logged between two days, inclusive. */
export function creditsBetween(history: readonly Session[], from: string, to: string): PerMuscle {
  const t = zero();
  for (const s of history) if (s.date >= from && s.date <= to) for (const i of s.items) for (const x of i.sets) {
    const c = getEx(x.ex).credit;
    for (const m of MUSCLES) t[m] += c[m] ?? 0;
  }
  return t;
}
export const lastWeek = (history: readonly Session[], today: string) => creditsBetween(history, addDays(today, -6), today);
