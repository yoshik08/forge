import { findEx, getEx } from './catalog';
import { epley } from './overload';
import type { Exercise, Session, SetLog } from './types';

/** A PR typed in by hand. It sets the number to beat and the starting weight. It is never counted as training. */
export interface Best { ex: string; kg: number; reps: number; at: number }
export type Bests = Readonly<Record<string, Best>>;
export interface Pr { ex: string; kind: 'weight' | 'rep'; text: string }

const num = (n: number) => String(Math.round(n * 10) / 10);
/** Every earlier set of a lift, with the typed-in PR as one of them. */
export function pastSets(history: readonly Session[], bests: Bests, ex: string): SetLog[] {
  const out = history.flatMap((s) => s.items.flatMap((i) => i.sets)).filter((x) => x.ex === ex), b = bests[ex];
  return b ? [b, ...out] : out;
}

/** Is this set a record? Needs something to beat, so a first time never counts. */
export function setPr(set: SetLog, before: readonly SetLog[], today: readonly SetLog[] = []): Pr | null {
  if (!before.length) return null;
  const e = getEx(set.ex), all = [...before, ...today], unit = e.sec ? 's' : ' reps';
  if (e.assist) {
    const least = Math.min(...all.map((s) => s.kg));
    return set.kg < least ? { ex: set.ex, kind: 'weight', text: `${num(set.kg)} kg of help, down from ${num(least)}` } : null;
  }
  const top = Math.max(...all.map((s) => s.kg));
  if (set.kg > top) return { ex: set.ex, kind: 'weight', text: `${num(set.kg)} kg, up from ${num(top)}` };
  // More reps than any set at this weight or heavier. A light set after a heavy PR is not a record,
  // so it must also match a weight lifted before or beat every estimated max.
  const reps = Math.max(0, ...all.filter((s) => s.kg >= set.kg).map((s) => s.reps));
  const fair = all.some((s) => s.kg === set.kg) || epley(set.kg, set.reps) > Math.max(...all.map((s) => epley(s.kg, s.reps)));
  return set.reps > reps && fair ? { ex: set.ex, kind: 'rep', text: `${set.reps}${unit}${set.kg ? ` at ${num(set.kg)} kg` : ''}, up from ${reps}` } : null;
}

/** One record per lift: the heaviest, or else the last rep record. */
export function sessionPrs(s: Session, before: readonly Session[], bests: Bests): Pr[] {
  const sets = s.items.flatMap((i) => i.sets), out: Pr[] = [];
  for (const ex of new Set(sets.map((x) => x.ex))) {
    const mine = sets.filter((x) => x.ex === ex), past = pastSets(before, bests, ex);
    const found = mine.map((x, i) => setPr(x, past, mine.slice(0, i))).filter((p): p is Pr => !!p);
    const top = found.filter((p) => p.kind === 'weight').at(-1) ?? found.at(-1);
    if (top) out.push(top);
  }
  return out;
}

const better = (e: Exercise, a: { kg: number; reps: number }, b: { kg: number; reps: number }) => (a.kg === b.kg ? a.reps > b.reps : e.assist ? a.kg < b.kg : a.kg > b.kg);
export interface Record_ { e: Exercise; kg: number; reps: number; at: number; typed: boolean }
/** The best set of every lift, logged or typed in, most recent first. */
export function records(history: readonly Session[], bests: Bests): Record_[] {
  const top = new Map<string, Record_>();
  const see = (s: SetLog, typed: boolean) => {
    const e = findEx(s.ex), was = top.get(s.ex);
    if (e && (!was || better(e, s, was))) top.set(s.ex, { e, kg: s.kg, reps: s.reps, at: s.at, typed });
  };
  Object.values(bests).forEach((b) => see(b, true));
  for (const h of history) for (const i of h.items) for (const s of i.sets) see(s, false);
  return [...top.values()].sort((a, b) => b.at - a.at);
}
