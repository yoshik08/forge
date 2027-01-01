import { getEx } from './catalog';
import { nextTarget, type Context } from './overload';
import { nextSession } from './plan';
import type { Item, Plan, Profile, Session, SetLog } from './types';

export function createQuest(plan: Plan, profile: Profile, history: readonly Session[], ctx: Context): Session {
  const s = nextSession(plan, profile);
  return {
    id: `${plan.seed}-${plan.done}`, date: ctx.today, name: s.name, n: plan.done, kind: 'quest',
    items: s.slots.map((x) => ({ key: x.key, ex: x.ex, count: x.sets, sets: [], target: nextTarget(getEx(x.ex), x.sets, history, ctx) })),
  };
}

export const setsDone = (s: Session) => s.items.reduce((n, i) => n + i.sets.length, 0);
export const setsPlanned = (s: Session) => s.items.reduce((n, i) => n + Math.max(i.count, i.sets.length), 0);
export const itemDone = (i: Item) => i.sets.length >= i.count;
export const questDone = (s: Session) => s.items.every(itemDone);
export const tonnage = (sets: readonly SetLog[]) => sets.reduce((n, s) => n + (getEx(s.ex).assist || getEx(s.ex).sec ? 0 : s.kg * s.reps), 0);

/** What the next set should be: the planned reps, at whatever weight was just used. */
export function upcoming(i: Item): { kg: number; reps: number } {
  const last = i.sets.at(-1);
  const reps = i.target.reps[Math.min(i.sets.length, i.target.reps.length - 1)] ?? getEx(i.ex).lo;
  if (!last || last.ex !== i.ex) return { kg: i.target.kg, reps };
  // A changed weight means the plan's rep numbers no longer apply, so repeat what was just done.
  return { kg: last.kg, reps: last.kg === i.target.kg ? reps : last.reps };
}

export function swapItem(i: Item, ex: string, history: readonly Session[], ctx: Context): Item {
  return { ...i, ex, target: nextTarget(getEx(ex), i.count, history, ctx) };
}

/** Warm-up ramp for heavy first lifts. Shown as a hint, never logged. */
export function warmup(i: Item): { kg: number; reps: number }[] {
  const e = getEx(i.ex), kg = i.target.kg;
  if (!e.compound || e.assist || kg < 30) return [];
  const bar = e.equip === 'barbell' ? 20 : 0;
  const at = (f: number) => Math.max(bar, Math.round((kg * f) / 2.5) * 2.5);
  return [{ kg: at(0.5), reps: 8 }, { kg: at(0.75), reps: 4 }].filter((s, n, a) => s.kg < kg && (n === 0 || s.kg !== a[0]!.kg));
}

/** Rough session length in minutes: 40 s per set plus rest, per side for one-sided moves. */
export const estimateMinutes = (s: Session) =>
  Math.round(s.items.reduce((t, i) => { const e = getEx(i.ex); return t + i.count * (40 * (e.uni ? 2 : 1) + e.rest); }, 0) / 60);
