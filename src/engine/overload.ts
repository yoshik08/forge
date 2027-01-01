import { findEx } from './catalog';
import { daysBetween } from './dates';
import type { Best, Bests } from './records';
import type { BodyStats, Exercise, Level, Session, SetLog, Target } from './types';

export const STEP = 2.5;
export const roundStep = (kg: number) => Math.max(0, Math.round(kg / STEP) * STEP);
export const floorStep = (kg: number) => Math.max(0, Math.floor(kg / STEP + 1e-9) * STEP);

/** Epley estimate. Reps are capped because the formula drifts on long sets. */
export const epley = (kg: number, reps: number, cap = 20): number => (reps <= 0 ? 0 : reps === 1 ? kg : kg * (1 + Math.min(reps, cap) / 30));

/** Load actually moved: added weight plus the share of body weight the lift involves. */
export const effectiveKg = (e: Exercise, kg: number, body = 0): number => (e.assist ? 0 : kg + (e.bw ?? 0) * body);

export interface Entry { date: string; sets: SetLog[] }
export function entriesFor(ex: string, history: readonly Session[]): Entry[] {
  const out: Entry[] = [];
  for (const s of history) {
    const sets = s.items.flatMap((i) => i.sets).filter((x) => x.ex === ex);
    if (sets.length) out.push({ date: s.date, sets });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * Top of the rep range at this weight. When one 2.5 kg step is more than 10% of the load,
 * reps climb first until the heavier weight is realistic for the bottom of the range.
 */
export function ceiling(e: Exercise, kg: number): number {
  if (e.sec) return e.hi;
  if (kg <= 0 || STEP <= kg * 0.1) return e.hi;
  const needed = 30 * (((kg + STEP) * (1 + e.lo / 30)) / kg - 1);
  return Math.round(Math.min(e.hi + 8, Math.max(e.hi, needed)));
}

const LEVEL_SHARE: Record<Level, number> = { beginner: 0.3, intermediate: 0.5, advanced: 0.7 };
const EQUIP_MIN: Partial<Record<Exercise['equip'], number>> = { barbell: 20, dumbbell: 2.5, cable: 5, machine: 10, kettlebell: 10 };

/** Where to start from a typed-in PR: about 90% of what it says you can do for a full set. */
function fromBest(e: Exercise, b: Best, count: number, body = 70): Target {
  const all = (n: number) => Array.from({ length: count }, () => n), share = (e.bw ?? 0) * body;
  const why = `From your PR, ${b.kg > 0 ? `${b.kg} kg × ` : ''}${b.reps}${e.sec ? 's' : b.kg > 0 ? '' : ' reps'}.`;
  if (e.assist) return { kg: b.kg + STEP, reps: all(e.lo), why, fresh: true };
  const kg = Math.min(b.kg, Math.max(0, floorStep((epley(b.kg + share, b.reps, e.bw ? 30 : 20) * 0.9) / (1 + e.hi / 30) - share)));
  if (e.sec || b.kg === 0 || kg === 0) return { kg, reps: all(Math.max(1, b.kg === 0 ? Math.round(b.reps * 0.8) : e.lo)), why, fresh: true };
  return { kg, reps: all(e.lo), why, fresh: true };
}

function firstWeight(e: Exercise, history: readonly Session[], level: Level, body: BodyStats, bests: Bests): { kg: number; from?: string } {
  if (e.assist) return { kg: e.start ?? 30 };
  if (e.equip === 'bodyweight' || e.equip === 'band') return { kg: 0 };
  const min = Math.min(e.start ?? Infinity, EQUIP_MIN[e.equip] ?? 2.5);
  const goal = 1 + e.hi / 30;
  // Scale from the latest lift for the same muscle, using the ratio of their strength references.
  if (e.ref > 0) {
    const known = [...[...history].reverse().flatMap((h) => h.items.flatMap((x) => x.sets)), ...Object.values(bests)];
    for (const s of known) {
      const o = findEx(s.ex);
      if (!o || o.id === e.id || o.primary !== e.primary || o.compound !== e.compound || !o.ref || o.assist || o.bw || s.kg <= 0) continue;
      return { kg: Math.max(min, floorStep((epley(s.kg, s.reps) * (e.ref / o.ref) * 0.85) / goal)), from: o.name };
    }
    const kg = body.kg ?? 65;
    const sex = body.sex === 'female' ? 0.65 : 1;
    return { kg: Math.max(min, floorStep((e.ref * kg * sex * LEVEL_SHARE[level]) / goal)) };
  }
  return { kg: e.start ?? min };
}

export interface Context { level: Level; body: BodyStats; today: string; bests?: Bests }

/** Double progression: fill the rep range, then add 2.5 kg and start again at the bottom. */
export function nextTarget(e: Exercise, count: number, history: readonly Session[], ctx: Context): Target {
  const all = (n: number) => Array.from({ length: count }, () => n);
  const unit = e.sec ? 's' : ' reps';
  const past = entriesFor(e.id, history);
  const last = past.at(-1), best = ctx.bests?.[e.id];
  // A PR typed in after the last session is newer information than that session.
  if (best && (!last || best.at > Math.max(...last.sets.map((s) => s.at)))) return fromBest(e, best, count, ctx.body.kg);
  if (!last) {
    const f = firstWeight(e, history, ctx.level, ctx.body, ctx.bests ?? {});
    const why = f.kg === 0 ? `First time. Find your clean ${e.sec ? 'hold' : 'reps'}; the plan builds from there.`
      : f.from ? `Estimated from your ${f.from}. Adjust it once and it sticks.`
        : 'Starting estimate. Adjust it once and it sticks.';
    return { kg: f.kg, reps: all(e.lo), why, fresh: true };
  }
  const kg = last.sets.reduce((a, s) => (e.assist ? Math.min(a, s.kg) : Math.max(a, s.kg)), last.sets[0]!.kg);
  const work = last.sets.filter((s) => s.kg === kg);
  const reps = work.map((s) => s.reps);
  const idle = daysBetween(last.date, ctx.today);
  const top = ceiling(e, kg);

  if (idle > 21 && kg > 0) {
    const back = e.assist ? kg + STEP : Math.max(0, floorStep(kg * 0.9));
    return { kg: back, reps: all(e.lo), why: `${idle} days since the last one. Easing back in.`, fresh: false };
  }
  const prev = past.at(-2);
  const failed = (x: Entry) => x.sets.filter((s) => s.kg === kg).some((s) => s.reps < e.lo);
  if (!e.assist && kg > 0 && failed(last) && prev && prev.sets.some((s) => s.kg === kg) && failed(prev)) {
    return { kg: Math.max(0, floorStep(kg * 0.9)), reps: all(e.lo), why: 'Missed the range twice. Reset 10% and build back.', fresh: false };
  }
  if (work.length >= Math.min(count, 2) && reps.every((r) => r >= top)) {
    if (e.assist) {
      const less = Math.max(0, kg - STEP);
      return { kg: less, reps: all(e.lo), why: kg > 0 ? `All reps hit. ${kg - less} kg less help.` : 'No help needed. Swap to full pull-ups.', fresh: false };
    }
    if (kg > 0) return { kg: kg + STEP, reps: all(e.lo), why: `All reps hit at ${kg} kg. Up ${STEP} kg.`, fresh: false };
    const more = reps.map((r) => r + (e.sec ? 5 : 1));
    return { kg, reps: all(0).map((_, i) => more[i] ?? more.at(-1)!), why: 'All reps hit. Keep adding, or swap to a harder version.', fresh: false };
  }
  const step = e.sec ? 5 : 1;
  const limit = Math.max(top, e.hi);
  const next = all(0).map((_, i) => {
    const r = reps[i] ?? reps.at(-1)!;
    return Math.max(e.lo, Math.min(limit, r + step));
  });
  return { kg, reps: next, why: `Last time: ${kg > 0 ? `${kg} kg, ` : ''}${reps.join(' / ')}${unit}.`, fresh: false };
}
