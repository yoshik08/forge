import { describe, expect, it } from 'vitest';
import { MEALS } from '../src/data/meals';
import { allows, amount, cheapestDay, costOf, FOODS, getFood, hitsTarget, isBudgetProtein, macrosOf, mealSwaps, mealType, planDay, proteinPrices, shoppingList, SLOTS, type DietType } from '../src/engine/diet';
import { dailyTargets, KCAL_FLOOR, mifflin } from '../src/engine/macros';
import type { BodyStats, Days, Goal } from '../src/engine/types';

const man: Required<BodyStats> = { kg: 75, cm: 175, age: 25, sex: 'male' }, woman: Required<BodyStats> = { kg: 58, cm: 160, age: 28, sex: 'female' };

describe('calories and macros', () => {
  it('uses Mifflin-St Jeor', () => {
    expect(mifflin(man)).toBe(750 + 1093.75 - 125 + 5);
    expect(mifflin(woman)).toBe(580 + 1000 - 140 - 161);
  });
  it('never cuts below the floor or more than 20% under maintenance, for any body', () => {
    for (const sex of ['male', 'female'] as const) for (let kg = 40; kg <= 150; kg += 10) for (const cm of [145, 160, 175, 195]) for (const age of [18, 35, 60]) for (const d of [3, 4, 5, 6] as Days[]) {
      const t = dailyTargets({ kg, cm, age, sex }, 'cut', d), tag = `${sex} ${kg}kg ${cm}cm ${age} ${d}d`;
      if (t.note !== 'minor' && t.note !== 'underweight') expect(t.rest.k, tag).toBeGreaterThanOrEqual(KCAL_FLOOR[sex] - 4);
      expect(t.rest.k, tag).toBeGreaterThanOrEqual(Math.floor(t.maintenance * 0.8) - 4);
    }
  });
  it('gives training days more carbs, with protein and fat unchanged', () => {
    for (const g of ['cut', 'bulk', 'recomp'] as Goal[]) { const t = dailyTargets(man, g, 4); expect(t.train.c).toBeGreaterThan(t.rest.c); expect(t.train.p).toBe(t.rest.p); expect(t.train.f).toBe(t.rest.f); }
  });
  it('orders the goals, and refuses a deficit for minors and underweight people', () => {
    const k = (g: Goal) => dailyTargets(man, g, 4).rest.k;
    expect(k('cut')).toBeLessThan(k('recomp'));
    expect(k('recomp')).toBeLessThan(k('bulk'));
    expect(dailyTargets({ ...man, age: 16 }, 'cut', 4)).toMatchObject({ note: 'minor' });
    expect(dailyTargets({ ...man, kg: 52 }, 'cut', 4)).toMatchObject({ note: 'underweight' });
    expect(dailyTargets({ ...man, age: 16 }, 'cut', 4).rest.k).toBeGreaterThan(dailyTargets(man, 'cut', 4).rest.k);
  });
  it('macros add up to the calories', () => {
    const t = dailyTargets(woman, 'recomp', 5).rest;
    expect(Math.abs(t.p * 4 + t.c * 4 + t.f * 9 - t.k)).toBeLessThan(12);
  });
});

describe('food and meal data', () => {
  it('traces every food to USDA and a price source', () => {
    for (const f of FOODS) { expect(f.fdc, f.id).toBeGreaterThan(0); expect(f.usda).toBeTruthy(); expect(f.rs).toBeGreaterThan(0); expect(f.src).toBeTruthy(); expect(f.url).toMatch(/^https:/); expect(Math.abs(f.p * 4 + f.c * 4 + f.f * 9 - f.k), f.id).toBeLessThan(Math.max(10, f.k * 0.12)); }
  });
  it('covers every slot and diet with choices, all from known foods', () => {
    expect(new Set(MEALS.map((m) => m.id)).size).toBe(MEALS.length);
    for (const m of MEALS) { expect(m.steps.length).toBeGreaterThan(0); m.items.forEach(([f]) => expect(getFood(f)).toBeDefined()); }
    for (const s of SLOTS) for (const d of ['veg', 'egg', 'omni'] as DietType[]) expect(MEALS.filter((m) => m.slots.includes(s) && allows(d, m)).length, `${s} ${d}`).toBeGreaterThanOrEqual(5);
  });
  it('never offers meat or eggs to a vegetarian, or meat to an eggetarian', () => {
    for (const m of MEALS) { const has = (f: string) => m.items.some(([x]) => x === f); if (allows('veg', m)) expect(has('egg') || has('chicken')).toBe(false); if (allows('egg', m)) expect(has('chicken')).toBe(false); expect(mealType(m)).toBeDefined(); }
  });
});

describe('day planner', () => {
  const cases: [string, Required<BodyStats>, Goal, Days][] = [['man bulking', man, 'bulk', 4], ['man cutting', man, 'cut', 4], ['woman recomping', woman, 'recomp', 3], ['woman cutting', woman, 'cut', 5], ['big man', { kg: 100, cm: 185, age: 30, sex: 'male' }, 'recomp', 6]];
  for (const [name, b, g, d] of cases) for (const diet of ['veg', 'egg', 'omni'] as DietType[]) it(`lands on target for a ${name}, ${diet}, all week`, () => {
    const t = dailyTargets(b, g, d).train, recent: string[][] = [];
    for (let i = 0; i < 7; i++) {
      const r = planDay({ target: t, diet, prices: {}, seed: `d${i}`, budget: null, recent });
      expect(r.onTarget, `day ${i}: ${JSON.stringify(r.macros)} vs ${JSON.stringify(t)}`).toBe(true);
      expect(r.meals.map((m) => m.slot)).toEqual(SLOTS);
      expect(new Set(r.meals.map((m) => m.meal)).size).toBe(5);
      recent.unshift(r.meals.map((m) => m.meal));
    }
    expect(new Set(recent.flat()).size, 'variety across the week').toBeGreaterThanOrEqual(12);
  });
  it('stays inside the budget when it can, and still hits protein', () => {
    const t = dailyTargets(man, 'bulk', 4).rest;
    for (const diet of ['veg', 'egg', 'omni'] as DietType[]) {
      const low = cheapestDay({ target: t, diet, prices: {} }), budget = Math.ceil(low.cost * 1.15);
      const r = planDay({ target: t, diet, prices: {}, seed: 'x', budget });
      expect(r.cost, diet).toBeLessThanOrEqual(budget + 0.5);
      expect(r.onTarget, diet).toBe(true);
      expect(low.onTarget).toBe(true);
    }
  });
  it('never makes a wider diet cost more', () => {
    for (const b of [man, woman]) { const t = dailyTargets(b, 'cut', 4).rest, c = (diet: DietType) => cheapestDay({ target: t, diet, prices: {} }).cost; expect(c('omni')).toBeLessThanOrEqual(c('egg')); expect(c('egg')).toBeLessThanOrEqual(c('veg')); }
  });
  it('says so when the budget is impossible instead of hiding it', () => {
    const r = planDay({ target: dailyTargets(man, 'bulk', 4).rest, diet: 'veg', prices: {}, seed: 'x', budget: 20 });
    expect(r.withinBudget).toBe(false);
  });
  it('reacts to your own prices', () => {
    const t = dailyTargets(man, 'recomp', 4).rest, has = (prices: Record<string, number>) => planDay({ target: t, diet: 'veg', prices, seed: 'x', budget: 110 }).meals.flatMap((m) => m.items).filter((i) => i.food === 'soya').reduce((n, i) => n + i.g, 0);
    expect(has({ soya: 2500 })).toBeLessThan(has({}));
  });
  it('keeps meals you already ate and replans around them', () => {
    const t = dailyTargets(man, 'recomp', 4).rest, a = planDay({ target: t, diet: 'omni', prices: {}, seed: 'x', budget: null });
    const eaten = a.meals[0]!, b = planDay({ target: t, diet: 'omni', prices: {}, seed: 'y', budget: null, locked: [eaten] });
    expect(b.meals[0]).toEqual(eaten);
    expect(hitsTarget(b.macros, t)).toBe(true);
  });
});

describe('swaps, prices and shopping', () => {
  const t = dailyTargets(man, 'recomp', 4).rest, day = planDay({ target: t, diet: 'omni', prices: {}, seed: 'x', budget: null });
  it('applies every filter honestly', () => {
    for (const cur of day.meals) {
      for (const o of mealSwaps(cur, 'omni', ['veg'], {})) expect(mealType(MEALS.find((m) => m.id === o.meal)!)).toBe('veg');
      for (const o of mealSwaps(cur, 'omni', ['quick'], {})) expect(MEALS.find((m) => m.id === o.meal)!.mins).toBeLessThanOrEqual(10);
      for (const o of mealSwaps(cur, 'omni', ['budget'], {})) expect(isBudgetProtein(MEALS.find((m) => m.id === o.meal)!, {})).toBe(true);
      expect(mealSwaps(cur, 'veg', [], {}).length).toBeGreaterThan(2);
    }
  });
  it('adds up the shopping list', () => {
    const list = shoppingList([day, day], {});
    expect(list.reduce((n, l) => n + l.rs, 0)).toBeCloseTo(day.cost * 2, 5);
    expect(costOf([{ food: 'egg', g: 100 }], { egg: 200 })).toBe(20);
  });
  it('ranks protein by price and respects the diet', () => {
    expect(proteinPrices('omni', {})[0]!.food.id).toBe('soya');
    expect(proteinPrices('veg', {}).some((x) => ['egg', 'chicken'].includes(x.food.id))).toBe(false);
    expect(proteinPrices('omni', { soya: 9999 })[0]!.food.id).not.toBe('soya');
  });
  it('writes amounts the way people cook', () => {
    expect(amount({ food: 'egg', g: 150 })).toBe('3 eggs');
    expect(amount({ food: 'milk', g: 250 })).toBe('250 ml');
    expect(amount({ food: 'rice', g: 1400 })).toBe('1.4 kg');
    expect(Math.round(macrosOf([{ food: 'egg', g: 100 }]).p * 10) / 10).toBe(12.6);
  });
});
