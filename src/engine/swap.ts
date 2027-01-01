import { EXERCISES, fitsKit, fitsLevel, getEx } from './catalog';
import { MUSCLES, type Exercise, type Kit, type Level } from './types';

export interface SwapOption { ex: Exercise; inKit: boolean }

/** 0..1 overlap of the muscles two exercises train. */
export function likeness(a: Exercise, b: Exercise): number {
  let same = 0, all = 0;
  for (const m of MUSCLES) {
    const x = a.credit[m] ?? 0, y = b.credit[m] ?? 0;
    same += Math.min(x, y);
    all += Math.max(x, y);
  }
  return all ? same / all : 0;
}

/**
 * Up to five replacements that share the primary muscle and fit the equipment filter.
 * A compound lift is only offered compound replacements with the same movement direction first,
 * so a swap cannot quietly remove a push, pull, hinge or squat from the week.
 * If fewer than three fit the filter, the closest other options follow, marked inKit = false.
 */
export function swapOptions(id: string, kit: Kit, level: Level, exclude: readonly string[] = [], limit = 5): SwapOption[] {
  const from = getEx(id);
  const rank = (e: Exercise) =>
    likeness(from, e) * 10 + (e.pattern === from.pattern ? 6 : 0) + (e.compound === from.compound ? 4 : 0) - e.tier
    + (kit !== 'gym' && e.equip !== 'bodyweight' ? 1.5 : 0) - (e.equip === from.equip ? 1 : 0);
  const pool = EXERCISES.filter((e) => e.id !== id && !exclude.includes(e.id) && fitsLevel(e, level === 'beginner' ? 'intermediate' : level)
    && (e.primary === from.primary || e.credit[from.primary] === 1));
  const sorted = [...pool].sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
  const fits = sorted.filter((e) => fitsKit(e, kit)).slice(0, limit).map((ex) => ({ ex, inKit: true }));
  if (fits.length >= 3) return fits;
  const extra = sorted.filter((e) => !fitsKit(e, kit)).slice(0, 3 - fits.length).map((ex) => ({ ex, inKit: false }));
  return [...fits, ...extra];
}
