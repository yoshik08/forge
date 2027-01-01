import { describe, expect, it } from 'vitest';
import { EXERCISES, findEx, fitsKit, getEx } from '../src/engine/catalog';
import { ceiling, effectiveKg, epley, nextTarget, type Context } from '../src/engine/overload';
import { readV4, V4_MOVES } from '../src/engine/importV4';
import { swapOptions } from '../src/engine/swap';
import { createPlan } from '../src/engine/plan';
import { createQuest, upcoming, warmup } from '../src/engine/session';
import type { Kit, Session } from '../src/engine/types';

const BENCH = 'Barbell_Bench_Press_-_Medium_Grip', RAISE = 'Side_Lateral_Raise';
const ctx: Context = { level: 'intermediate', body: { kg: 75 }, today: '2027-01-10' };
const day = (date: string, ex: string, kg: number, reps: number[]): Session => ({
  id: date + ex, date, name: 't', n: 0, kind: 'quest', finishedAt: 1,
  items: [{ key: 'a', ex, count: reps.length, target: { kg, reps, why: '', fresh: false }, sets: reps.map((r, i) => ({ ex, kg, reps: r, at: i + 1 })) }],
});

describe('progressive overload', () => {
  const bench = getEx(BENCH); // 6-10 reps
  it('adds a rep until the top of the range', () => {
    const t = nextTarget(bench, 3, [day('2027-01-07', BENCH, 60, [8, 7, 7])], ctx);
    expect(t.kg).toBe(60);
    expect(t.reps).toEqual([9, 8, 8]);
  });
  it('adds 2.5 kg once every set reaches the top', () => {
    const t = nextTarget(bench, 3, [day('2027-01-07', BENCH, 60, [10, 10, 10])], ctx);
    expect(t.kg).toBe(62.5);
    expect(t.reps).toEqual([6, 6, 6]);
  });
  it('holds the weight when one set falls short', () => {
    expect(nextTarget(bench, 3, [day('2027-01-07', BENCH, 60, [10, 10, 9])], ctx).kg).toBe(60);
  });
  it('climbs reps past the range when 2.5 kg is too big a jump', () => {
    const raise = getEx(RAISE); // 12-20 reps
    expect(ceiling(raise, 5)).toBe(28);
    expect(nextTarget(raise, 3, [day('2027-01-07', RAISE, 5, [20, 20, 20])], ctx)).toMatchObject({ kg: 5, reps: [21, 21, 21] });
    expect(nextTarget(raise, 3, [day('2027-01-07', RAISE, 5, [28, 28, 28])], ctx).kg).toBe(7.5);
  });
  it('resets 10% after two misses at the same weight, and after a long break', () => {
    const miss = [day('2027-01-03', BENCH, 80, [5, 4, 4]), day('2027-01-07', BENCH, 80, [5, 5, 4])];
    expect(nextTarget(bench, 3, miss, ctx).kg).toBe(70);
    expect(nextTarget(bench, 3, [miss[1]!], ctx).kg).toBe(80);
    expect(nextTarget(bench, 3, [day('2026-11-01', BENCH, 80, [10, 10, 10])], ctx).kg).toBe(70);
  });
  it('reduces help on assisted pull-ups instead of adding weight', () => {
    const e = getEx('v4-assisted-pull-up');
    expect(nextTarget(e, 3, [day('2027-01-07', e.id, 30, [12, 12, 12])], ctx).kg).toBe(27.5);
  });
  it('estimates a rotated lift from a related one, never above it in proportion', () => {
    const t = nextTarget(getEx('Barbell_Incline_Bench_Press_-_Medium_Grip'), 3, [day('2027-01-07', BENCH, 60, [10, 10, 10])], ctx);
    expect(t.fresh).toBe(true);
    expect(t.kg).toBe(40);
    expect(t.why).toContain('Barbell Bench Press');
  });
  it('only ever proposes loads in 2.5 kg steps', () => {
    for (const e of EXERCISES) for (const level of ['beginner', 'intermediate', 'advanced'] as const) {
      const t = nextTarget(e, 3, [], { ...ctx, level });
      expect(t.kg % 2.5, e.id).toBe(0);
      expect(t.reps).toHaveLength(3);
    }
  });
  it('uses Epley with capped reps and counts moved body weight', () => {
    expect(epley(100, 1)).toBe(100);
    expect(epley(60, 10)).toBe(80);
    expect(epley(10, 50)).toBe(epley(10, 20));
    expect(effectiveKg(getEx('Pullups'), 10, 70)).toBe(80);
  });
});

describe('swaps', () => {
  const kits: Kit[] = ['gym', 'dumbbells', 'cables', 'bodyweight'];
  it('offers 3 to 5 options that train the same muscle, for every exercise and filter', () => {
    for (const e of EXERCISES) for (const kit of kits) {
      const o = swapOptions(e.id, kit, 'intermediate');
      expect(o.length, `${e.id} ${kit}`).toBeGreaterThanOrEqual(3);
      expect(o.length).toBeLessThanOrEqual(5);
      for (const x of o) {
        expect(x.ex.credit[e.primary], `${e.id} -> ${x.ex.id}`).toBe(1);
        expect(x.inKit).toBe(fitsKit(x.ex, kit));
      }
    }
  });
  it('keeps the movement direction for main compound lifts in a full gym', () => {
    for (const id of [BENCH, 'Barbell_Squat', 'Romanian_Deadlift', 'Wide-Grip_Lat_Pulldown', 'Standing_Military_Press', 'Seated_Cable_Rows'])
      expect(swapOptions(id, 'gym', 'intermediate')[0]!.ex.pattern).toBe(getEx(id).pattern);
  });
});

describe('quest session', () => {
  it('pre-fills the first set and carries a changed weight to the next one', () => {
    const p = { goal: 'bulk', days: 4, kit: 'gym', level: 'intermediate' } as const;
    const q = createQuest(createPlan(p, '2027-01-10', 's'), p, [], ctx);
    const i = q.items[0]!;
    expect(upcoming(i)).toEqual({ kg: i.target.kg, reps: i.target.reps[0] });
    const after = { ...i, sets: [{ ex: i.ex, kg: i.target.kg + 5, reps: 9, at: 1 }] };
    expect(upcoming(after)).toEqual({ kg: i.target.kg + 5, reps: 9 });
  });
  it('suggests lighter warm-ups only for heavy compound lifts', () => {
    const base = { key: 'a', count: 3, sets: [], target: { kg: 80, reps: [6], why: '', fresh: false } };
    expect(warmup({ ...base, ex: BENCH })).toEqual([{ kg: 40, reps: 8 }, { kg: 60, reps: 4 }]);
    expect(warmup({ ...base, ex: RAISE })).toEqual([]);
  });
});

describe('v4 import', () => {
  const known = (id: string) => !!findEx(id);
  it('maps all 59 v4 exercises to real v5 exercises', () => {
    expect(V4_MOVES).toHaveLength(59);
    for (const id of V4_MOVES) expect(known(id), id).toBe(true);
  });
  const days = { '2026-12-20': { sets: [{ i: 20, k: 60, r: 8, left: 2, at: 1e12 }, { i: 20, k: 40, r: 10, kind: 'warm-up' }, { i: 70, k: 5, r: 5 }], food: [], water: 0, kg: 72 } };
  it('reads a journal or its storage wrapper, skipping warm-ups and custom moves', () => {
    for (const input of [{ version: 4, days, weight: 55 }, { id: 1, date: 'x', data: { version: 4, days, weight: 55 } }]) {
      const r = readV4(input, known)!;
      expect(r.sessions).toHaveLength(1);
      expect(r.sessions[0]!.items[0]).toMatchObject({ ex: BENCH, count: 1 });
      expect(r.skippedSets).toBe(1);
      expect(r.kg).toBe(72);
    }
  });
  it('rejects anything else', () => {
    for (const bad of [null, 3, {}, { version: 9, days: {} }, { days: [] }]) expect(readV4(bad, known)).toBeNull();
  });
});
