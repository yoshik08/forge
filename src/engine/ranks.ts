import { getEx } from './catalog';
import { addDays } from './dates';
import { effectiveKg, epley } from './overload';
import { MUSCLES, type BodyStats, type Exercise, type Muscle, type Session, type SetLog } from './types';
import { creditsBetween, type PerMuscle, zero } from './volume';

/**
 * Every number that turns training into ranks lives here and in progress.ts.
 * They are game rules, not health or population norms. docs/PROGRESSION.md shows them as tables.
 */
export const RANKS = ['E', 'D', 'C', 'B', 'A', 'S', 'National Level', 'Shadow Monarch'] as const;
export const rankName = (r: number): string => { const n = RANKS[r] ?? 'E'; return n.length === 1 ? `${n}-Rank` : n; };
/** Muscle score (0-1000) needed for each rank. */
export const MUSCLE_RANK_AT = [0, 150, 300, 450, 600, 750, 900, 965] as const;
export const WEIGHTS = { strength: 0.45, volume: 0.25, trend: 0.1, consistency: 0.2 } as const;
export const FULL_WEEKLY_SETS = 10;
export const WEEK_COUNTS_AT = 3;
export const DEFAULT_BODY_KG = 70;
/** Strength references are written for men; this scales them for women. */
export const FEMALE_STRENGTH = 0.7;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const rankFor = (score: number, at: readonly number[]): number => at.reduce((r, min, i) => (score >= min ? i : r), 0);

/** Estimated 1RM of a set, counting moved body weight. */
export const setE1rm = (e: Exercise, s: SetLog, body: number): number => (e.sec || e.assist ? 0 : epley(effectiveKg(e, s.kg, body), s.reps, e.bw ? 30 : 20));
/** 0..1: how close a set comes to full strength marks for its lift. */
export const strengthMark = (e: Exercise, s: SetLog, b: BodyStats): number => {
  if (!e.ref) return 0;
  const kg = b.kg ?? DEFAULT_BODY_KG;
  return clamp(setE1rm(e, s, kg) / (e.ref * kg * (b.sex === 'female' ? FEMALE_STRENGTH : 1)));
};

export interface MuscleScore { score: number; rank: number; strength: number; volume: number; trend: number; consistency: number; toNext: number }

export function muscleScores(history: readonly Session[], today: string, body: BodyStats): Record<Muscle, MuscleScore> {
  const from = (days: number) => addDays(today, -days + 1);
  const recent = history.filter((s) => s.date >= from(56) && s.date <= today);
  const weeks = Array.from({ length: 8 }, (_, w) => creditsBetween(recent, addDays(today, -7 * w - 6), addDays(today, -7 * w)));
  const strength = zero();
  // Best estimated 1RM per exercise in the last 28 days and the 28 before.
  const now = new Map<string, number>(), before = new Map<string, number>();
  const cut = from(28);
  for (const s of recent) for (const i of s.items) for (const x of i.sets) {
    const e = getEx(x.ex), mark = strengthMark(e, x, body);
    for (const m of MUSCLES) if (e.credit[m] === 1) strength[m] = Math.max(strength[m], m === e.primary ? mark : mark * 0.9);
    const side = s.date >= cut ? now : before, v = setE1rm(e, x, body.kg ?? DEFAULT_BODY_KG);
    side.set(x.ex, Math.max(side.get(x.ex) ?? 0, v));
  }
  const change = zero(), seen = zero();
  for (const [ex, v] of now) {
    const old = before.get(ex), m = getEx(ex).primary;
    if (!old) continue;
    const c = v / old - 1;
    change[m] = seen[m] ? Math.max(change[m], c) : c;
    seen[m] = 1;
  }
  return Object.fromEntries(MUSCLES.map((m) => {
    const volume = clamp(weeks.slice(0, 4).reduce((n, w) => n + w[m], 0) / 4 / FULL_WEEKLY_SETS);
    const consistency = weeks.filter((w) => w[m] >= WEEK_COUNTS_AT).length / 8;
    // Needs the same lift in both four-week windows. Holding steady earns 0.7, +3% in four weeks earns full marks, -7% earns none.
    const trend = seen[m] ? clamp(0.7 + change[m] * 10) : 0;
    const score = Math.round(1000 * (WEIGHTS.strength * strength[m] + WEIGHTS.volume * volume + WEIGHTS.trend * trend + WEIGHTS.consistency * consistency));
    const rank = rankFor(score, MUSCLE_RANK_AT);
    return [m, { score, rank, strength: strength[m], volume, trend, consistency, toNext: Math.max(0, (MUSCLE_RANK_AT[rank + 1] ?? score) - score) }];
  })) as Record<Muscle, MuscleScore>;
}

export type Fatigue = 'fresh' | 'recovering' | 'fatigued';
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
export const fatigueState = (load: number): Fatigue => (load >= 2.5 ? 'fatigued' : load >= 0.5 ? 'recovering' : 'fresh');
