import type { BodyStats, Days, Goal } from './types';

export interface Macros { k: number; p: number; c: number; f: number }
export type Warn = 'minor' | 'underweight' | 'floor';
export interface Targets { rest: Macros; train: Macros; maintenance: number; water: number; note: Warn | null }

export const ACTIVITY: Record<Days, number> = { 3: 1.375, 4: 1.55, 5: 1.55, 6: 1.725 };
/** Calories against maintenance, and protein per kg. A cut never goes past 20% below maintenance. */
export const GOAL_RULE: Record<Goal, { k: number; p: number }> = { cut: { k: 0.8, p: 2 }, bulk: { k: 1.1, p: 1.6 }, recomp: { k: 1, p: 1.8 } };
export const KCAL_FLOOR = { male: 1500, female: 1200 } as const;
/** Training days get this much more carbohydrate. */
export const TRAIN_CARBS = 1.1;

/** Mifflin-St Jeor resting energy, kcal a day. */
export const mifflin = (b: Required<BodyStats>): number => 10 * b.kg + 6.25 * b.cm - 5 * b.age + (b.sex === 'male' ? 5 : -161);

export function dailyTargets(b: Required<BodyStats>, goal: Goal, days: Days): Targets {
  const maintenance = mifflin(b) * ACTIVITY[days], m2 = (b.cm / 100) ** 2, bmi = b.kg / m2;
  // No deficit for under-18s or anyone already underweight.
  const blocked: Warn | null = goal !== 'cut' ? null : b.age < 18 ? 'minor' : bmi < 18.5 ? 'underweight' : null;
  const rule = GOAL_RULE[blocked ? 'recomp' : goal];
  let k = maintenance * rule.k, note: Warn | null = blocked;
  if (goal === 'cut' && !blocked && k < KCAL_FLOOR[b.sex]) { k = KCAL_FLOOR[b.sex]; note = 'floor'; }
  // At a high body weight, protein follows the weight at BMI 27 so the target stays realistic.
  const p = rule.p * Math.min(b.kg, 27 * m2);
  const f = Math.max((k * 0.25) / 9, 0.7 * Math.min(b.kg, 27 * m2));
  const c = Math.max(60, (k - p * 4 - f * 9) / 4);
  const day = (carbs: number): Macros => ({ k: Math.round(p * 4 + carbs * 4 + f * 9), p: Math.round(p), c: Math.round(carbs), f: Math.round(f) });
  return { rest: day(c), train: day(c * TRAIN_CARBS), maintenance: Math.round(maintenance), water: b.sex === 'male' ? 2500 : 2000, note };
}
