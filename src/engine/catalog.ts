import data from '../data/exercises.json';
import type { Equip, Exercise, Kit, Level } from './types';

export const EXERCISES = data as unknown as Exercise[];
const byId = new Map(EXERCISES.map((e) => [e.id, e]));

export const findEx = (id: string): Exercise | undefined => byId.get(id);
export function getEx(id: string): Exercise {
  const e = byId.get(id);
  if (!e) throw new Error(`Unknown exercise ${id}`);
  return e;
}

/** Every kit includes body-weight moves, because they need no extra equipment. */
export const KIT_EQUIP: Record<Kit, readonly Equip[]> = {
  gym: ['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band', 'other'],
  dumbbells: ['dumbbell', 'bodyweight'],
  cables: ['cable', 'bodyweight'],
  bodyweight: ['bodyweight'],
};
export const fitsKit = (e: Exercise, kit: Kit): boolean => KIT_EQUIP[kit].includes(e.equip);

export const EQUIP_NAME: Record<Equip, string> = {
  barbell: 'Barbell', dumbbell: 'Dumbbell', cable: 'Cable', machine: 'Machine',
  bodyweight: 'Bodyweight', kettlebell: 'Kettlebell', band: 'Band', other: 'Plate / wheel',
};

export function fitsLevel(e: Exercise, level: Level): boolean {
  if (level === 'beginner') return e.level <= 2 && e.tier <= 2;
  if (level === 'intermediate') return e.level <= 2;
  return true;
}

/** Stable 0..1 pseudo-random number from a string, so plans are reproducible. */
export function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
