import foodData from '../data/foods.json';
import { MEALS, type Meal, type Slot } from '../data/meals';
import { hash01 } from './catalog';
import type { Macros } from './macros';

export type Role = 'carb' | 'protein' | 'fat' | 'veg';
export interface Food { id: string; name: string; fdc: number; usda: string; role: Role; step: number; unit: string; k: number; p: number; c: number; f: number; fib: number; rs: number; src: string; url: string; date: string }
export const FOODS = foodData as Food[];
const byId = new Map(FOODS.map((f) => [f.id, f]));
export function getFood(id: string): Food { const f = byId.get(id); if (!f) throw new Error(`Unknown food ${id}`); return f; }
export const findMeal = (id: string): Meal | undefined => MEALS.find((m) => m.id === id);

export type DietType = 'veg' | 'egg' | 'omni';
export const DIET_NAME: Record<DietType, string> = { omni: 'Omnivore', veg: 'Vegetarian', egg: 'Eggetarian' };
export type Prices = Readonly<Record<string, number>>;
export const SLOTS: readonly Slot[] = ['breakfast', 'pre', 'lunch', 'post', 'dinner'];
export const slotName = (s: Slot, training: boolean): string =>
  s === 'pre' ? (training ? 'Pre-Workout' : 'Morning snack') : s === 'post' ? (training ? 'Post-Workout' : 'Evening snack') : { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' }[s];

export interface Portion { food: string; g: number }
export interface PlannedMeal { slot: Slot; meal: string; items: Portion[] }
export interface DayPlan { meals: PlannedMeal[]; macros: Macros; cost: number }

export const ZERO: Macros = { k: 0, p: 0, c: 0, f: 0 };
export const addM = (a: Macros, b: Macros): Macros => ({ k: a.k + b.k, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f });
export const macrosOf = (items: readonly Portion[]): Macros => items.reduce((t, { food, g }) => { const f = getFood(food), x = g / 100; return addM(t, { k: f.k * x, p: f.p * x, c: f.c * x, f: f.f * x }); }, ZERO);
export const priceOf = (food: string, prices: Prices): number => prices[food] ?? getFood(food).rs;
export const costOf = (items: readonly Portion[], prices: Prices): number => items.reduce((n, { food, g }) => n + (priceOf(food, prices) * g) / 1000, 0);

const MEAT = new Set(['chicken']);
export const mealType = (m: Meal): DietType => (m.items.some(([f]) => MEAT.has(f)) ? 'omni' : m.items.some(([f]) => f === 'egg') ? 'egg' : 'veg');
export const allows = (diet: DietType, m: Meal): boolean => { const t = mealType(m); return t === 'veg' || diet === 'omni' || (diet === 'egg' && t === 'egg'); };

/** Most of any one food in a day, in grams. Keeps a cheap plan edible. */
const DAILY_MAX: Record<string, number> = { soya: 90, egg: 300, whey: 60, peanut: 50, paneer: 250, chicken: 400, curd: 700, milk: 800, besan: 120, toor: 130, moong: 130, masoor: 130, chanadal: 130, rajma: 130, chana: 130, banana: 300, rice: 320, atta: 300, oats: 120, poha: 130, sooji: 120, potato: 400 };

const P_RANGE = [0.5, 1.9] as const, C_RANGE = [0.4, 2.2] as const, FAT_RANGE = [0.7, 1.9] as const;
const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.max(lo, Math.min(hi, n));

// The planner scores thousands of menus, so each meal is flattened to numbers once.
interface Flat { meal: Meal; idx: number[]; g: number[]; role: Role[]; P: Macros; C: Macros; fat: Macros; veg: Macros }
const IDX = new Map(FOODS.map((f, i) => [f.id, i]));
const FLAT = new Map<string, Flat>(MEALS.map((meal) => {
  const of = (r: Role) => macrosOf(meal.items.filter(([f]) => getFood(f).role === r).map(([food, g]) => ({ food, g })));
  return [meal.id, { meal, idx: meal.items.map(([f]) => IDX.get(f)!), g: meal.items.map(([, g]) => g), role: meal.items.map(([f]) => getFood(f).role), P: of('protein'), C: of('carb'), fat: of('fat'), veg: of('veg') }];
}));

/** Multipliers for protein foods, starches and fats that put the day on its calorie and protein targets. */
function scales(meals: readonly Flat[], target: Macros, fixed: Macros): Record<Role, number> {
  let Pk = 0, Pp = 0, Pf = 0, Ck = 0, Cp = 0, Cf = 0, ak = 0, ap = 0, af = 0, Fk = fixed.k, Fp = fixed.p, Ff = fixed.f;
  for (const m of meals) {
    Pk += m.P.k; Pp += m.P.p; Pf += m.P.f; Ck += m.C.k; Cp += m.C.p; Cf += m.C.f;
    ak += m.fat.k; ap += m.fat.p; af += m.fat.f; Fk += m.veg.k; Fp += m.veg.p; Ff += m.veg.f;
  }
  // Oil and peanuts fill the fat target first, so a bulk is not all rice.
  const fat = af > 0 ? clamp((target.f - Ff - Pf - Cf) / af, FAT_RANGE) : 1;
  const needP = target.p - Fp - ap * fat, needK = target.k - Fk - ak * fat, det = Pp * Ck - Cp * Pk;
  const protein = clamp(Math.abs(det) > 1e-6 ? (needP * Ck - Cp * needK) / det : 1, P_RANGE);
  // When protein hits its limit, starch makes up the calories.
  const carb = clamp(Ck > 0 ? (needK - protein * Pk) / Ck : 1, C_RANGE);
  return { protein, carb, fat, veg: 1 };
}
const sized = (g: number, scale: number, step: number) => Math.max(step, Math.round((g * scale) / step) * step);

/** Sizes the given meals to the targets, scaling protein foods, starches and fats separately. */
export function portion(meals: readonly { slot: Slot; meal: Meal }[], target: Macros, fixed: Macros = ZERO): PlannedMeal[] {
  const k = scales(meals.map(({ meal }) => FLAT.get(meal.id)!), target, fixed);
  return meals.map(({ slot, meal }) => ({ slot, meal: meal.id, items: meal.items.map(([food, g]) => { const f = getFood(food); return { food, g: sized(g, k[f.role], f.step) }; }) }));
}

export interface PlanOptions {
  target: Macros; diet: DietType; prices: Prices; seed: string;
  /** Rupees for the day. Null plans without a limit. */
  budget: number | null;
  /** Meals from the last days, most recent first, to keep the menu moving. */
  recent?: readonly (readonly string[])[];
  /** Meals already eaten or chosen by hand. They stay exactly as they are. */
  locked?: readonly PlannedMeal[];
  /** Ignore variety and find the lowest cost that still meets the targets. */
  cheapest?: boolean;
}
export interface PlanResult extends DayPlan { onTarget: boolean; withinBudget: boolean }

const miss = (m: Macros, t: Macros): number => {
  const k = Math.abs(m.k / t.k - 1), p = Math.max(0, 1 - m.p / t.p), over = Math.max(0, m.p / t.p - 1.25), f = Math.max(0, m.f / t.f - 1.35);
  return 120 * Math.max(0, k - 0.04) + 160 * Math.max(0, p - 0.03) + 25 * over + 18 * f;
};
export const hitsTarget = (m: Macros, t: Macros): boolean => Math.abs(m.k / t.k - 1) <= 0.08 && m.p >= t.p * 0.92;

/**
 * Picks five meals, sizes them to the day's targets, and keeps the total under budget.
 * Starts from several seeded menus and swaps one meal at a time while the score improves.
 */
export function planDay(o: PlanOptions): PlanResult {
  const locked = o.locked ?? [], open = SLOTS.filter((s) => !locked.some((l) => l.slot === s));
  const pool = Object.fromEntries(open.map((s) => [s, MEALS.filter((m) => m.slots.includes(s) && allows(o.diet, m))])) as Record<Slot, Meal[]>;
  const fixed = locked.reduce((t, l) => addM(t, macrosOf(l.items)), ZERO), spent = locked.reduce((n, l) => n + costOf(l.items, o.prices), 0);
  const lockedIds = locked.map((l) => l.meal);
  const taste = new Map<string, number>();
  for (const m of MEALS) {
    const ago = (o.recent ?? []).findIndex((d) => d.includes(m.id));
    taste.set(m.id, hash01(`${o.seed}|${m.id}`) * 4 + (ago === 0 ? 9 : ago === 1 ? 5 : ago === 2 ? 2 : 0));
  }
  const rs = FOODS.map((f) => priceOf(f.id, o.prices) / 1000), cap = FOODS.map((f) => DAILY_MAX[f.id] ?? 1e9), base = new Float64Array(FOODS.length), day = new Float64Array(FOODS.length);
  for (const l of locked) for (const i of l.items) base[IDX.get(i.food)!]! += i.g;
  const weight = o.cheapest ? 14 : o.budget !== null ? 4 : 1;
  const rate = (pick: readonly Meal[]): number => {
    const flat = pick.map((m) => FLAT.get(m.id)!), s = scales(flat, o.target, fixed);
    let k = fixed.k, p = fixed.p, f = fixed.f, cost = spent, score = 0;
    day.set(base);
    for (const m of flat) for (let i = 0; i < m.idx.length; i++) {
      const n = m.idx[i]!, food = FOODS[n]!, g = sized(m.g[i]!, s[m.role[i]!], food.step), x = g / 100;
      k += food.k * x; p += food.p * x; f += food.f * x; cost += rs[n]! * g; day[n]! += g;
      // Token starch portions look silly next to a curry, and huge ones are hard to finish.
      if (m.role[i] === 'carb') { const r = g / m.g[i]!; score += 7 * Math.max(0, 0.6 - r) + 7 * Math.max(0, r - 1.8); }
    }
    // With a budget, missing the targets has to hurt more than spending the money.
    score += miss({ k, p, c: 0, f }, o.target) * weight;
    score += o.cheapest ? cost : pick.reduce((n, m) => n + taste.get(m.id)!, 0);
    for (let i = 0; i < day.length; i++) if (day[i]! > cap[i]!) score += (day[i]! / cap[i]! - 1) * 40;
    for (let i = 0; i < pick.length; i++) if (pick.indexOf(pick[i]!) !== i || lockedIds.includes(pick[i]!.id)) score += 30;
    return o.budget !== null ? score + Math.max(0, cost - o.budget) * 2.5 : score;
  };
  const build = (pick: readonly Meal[]): PlanResult => {
    const meals = [...locked, ...portion(open.map((slot, i) => ({ slot, meal: pick[i]! })), o.target, fixed)].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
    const all = meals.flatMap((m) => m.items), macros = macrosOf(all), cost = costOf(all, o.prices);
    return { meals, macros, cost, onTarget: hitsTarget(macros, o.target), withinBudget: o.budget === null || cost <= o.budget + 0.5 };
  };
  if (!open.length) { const all = locked.flatMap((l) => l.items), macros = macrosOf(all); return { meals: [...locked], macros, cost: spent, onTarget: hitsTarget(macros, o.target), withinBudget: o.budget === null || spent <= o.budget }; }
  let best: Meal[] = [], bestScore = Infinity;
  for (let start = 0; start < 6; start++) {
    const pick = open.map((s) => pool[s][Math.floor(hash01(`${o.seed}|${start}|${s}`) * pool[s].length)]!);
    let now = rate(pick);
    for (let improved = true, guard = 0; improved && guard < 12; guard++) {
      improved = false;
      open.forEach((s, i) => {
        let top = pick[i]!;
        for (const m of pool[s]) {
          if (m === top) continue;
          pick[i] = m;
          const t = rate(pick);
          if (t < now - 1e-9) { now = t; top = m; improved = true; }
        }
        pick[i] = top;
      });
    }
    if (now < bestScore) { bestScore = now; best = [...pick]; }
  }
  return build(best);
}

/** The least a day on these targets can cost, and the plan that does it. */
const lowMemo = new Map<string, PlanResult>();
export function cheapestDay(o: Omit<PlanOptions, 'budget' | 'recent' | 'seed' | 'cheapest'>): PlanResult {
  const key = JSON.stringify([o.target, o.diet, o.prices, o.locked ?? 0]), known = lowMemo.get(key);
  if (known) return known;
  // A wider diet can always eat the narrower menu, so it can never cost more.
  const diets: DietType[] = o.diet === 'omni' ? ['veg', 'egg', 'omni'] : o.diet === 'egg' ? ['veg', 'egg'] : ['veg'];
  const all = diets.map((diet) => planDay({ ...o, diet, budget: null, seed: 'cheapest', recent: [], cheapest: true }));
  const low = all.reduce((a, b) => (Number(b.onTarget) - Number(a.onTarget) || a.cost - b.cost) > 0 ? b : a);
  if (lowMemo.size > 24) lowMemo.clear();
  lowMemo.set(key, low);
  return low;
}

export type MealFilter = 'veg' | 'egg' | 'omni' | 'budget' | 'quick';
export const FILTER_NAME: Record<MealFilter, string> = { omni: 'Omnivore', veg: 'Vegetarian', egg: 'Eggetarian', budget: 'High-Protein Budget', quick: 'Under 10 Mins' };
/** At least 20 g of protein per base portion, and at least 1 g for each rupee. */
export const isBudgetProtein = (m: Meal, prices: Prices): boolean => {
  const items = m.items.map(([food, g]) => ({ food, g })), p = macrosOf(items).p;
  return p >= 20 && p / costOf(items, prices) >= 1;
};

/** Replacements for one meal, resized to the calories and protein the old one provided. */
export function mealSwaps(current: PlannedMeal, diet: DietType, filters: readonly MealFilter[], prices: Prices, exclude: readonly string[] = []): PlannedMeal[] {
  const base: DietType = filters.includes('omni') ? 'omni' : filters.includes('egg') ? 'egg' : filters.includes('veg') ? 'veg' : diet;
  const goal = macrosOf(current.items);
  return MEALS.filter((m) => m.id !== current.meal && !exclude.includes(m.id) && m.slots.includes(current.slot) && allows(base, m)
    && (!filters.includes('budget') || isBudgetProtein(m, prices)) && (!filters.includes('quick') || m.mins <= 10))
    .map((meal) => portion([{ slot: current.slot, meal }], goal)[0]!)
    .sort((a, b) => Math.abs(macrosOf(a.items).p - goal.p) * 4 + Math.abs(macrosOf(a.items).k - goal.k) - Math.abs(macrosOf(b.items).p - goal.p) * 4 - Math.abs(macrosOf(b.items).k - goal.k));
}

export interface ShopLine { food: string; g: number; rs: number }
export function shoppingList(days: readonly DayPlan[], prices: Prices): ShopLine[] {
  const t = new Map<string, number>();
  for (const d of days) for (const m of d.meals) for (const i of m.items) t.set(i.food, (t.get(i.food) ?? 0) + i.g);
  return [...t].map(([food, g]) => ({ food, g, rs: (priceOf(food, prices) * g) / 1000 })).sort((a, b) => b.rs - a.rs);
}
/** Cheapest protein first, in rupees per 10 g. */
export const proteinPrices = (diet: DietType, prices: Prices): { food: Food; rs: number }[] =>
  FOODS.filter((f) => f.role === 'protein' && (diet === 'omni' || !MEAT.has(f.id)) && (diet !== 'veg' || f.id !== 'egg'))
    .map((food) => ({ food, rs: priceOf(food.id, prices) / (food.p * 10) * 10 })).sort((a, b) => a.rs - b.rs);

/** "3 eggs", "120 g paneer". */
export const itemText = (i: Portion): string => (i.food === 'egg' ? amount(i) : `${amount(i)} ${getFood(i.food).name.toLowerCase()}`);
const qty = (n: number) => (n >= 1000 ? `${(Math.round(n / 50) / 20).toLocaleString()} ` : `${Math.round(n)} `);
/** "3 eggs", "250 ml", "1.4 kg". */
export function amount({ food, g }: Portion): string {
  const f = getFood(food);
  if (food === 'egg') { const n = Math.round(g / 50); return `${n} ${n === 1 ? 'egg' : 'eggs'}`; }
  if (f.unit === 'ml') return qty(g) + (g >= 1000 ? 'L' : 'ml');
  return qty(g) + (g >= 1000 ? 'kg' : 'g');
}
