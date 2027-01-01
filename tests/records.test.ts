import { describe, expect, it } from 'vitest';
import { getEx } from '../src/engine/catalog';
import { epley, nextTarget, type Context } from '../src/engine/overload';
import { pastSets, records, sessionPrs, setPr, type Bests } from '../src/engine/records';
import { fatigueLoad, lastTrained, muscleStrength, recoveryOf, strengthMark } from '../src/engine/strength';
import type { Session } from '../src/engine/types';

const BENCH = 'Barbell_Bench_Press_-_Medium_Grip', INCLINE = 'Barbell_Incline_Bench_Press_-_Medium_Grip';
const noon = (d: string) => new Date(`${d}T12:00:00`).getTime();
const day = (date: string, kg = 60, reps = [8, 8, 8], ex = BENCH): Session => ({ id: date + ex, date, name: 't', n: 0, kind: 'quest', finishedAt: noon(date), items: [{ key: 'a', ex, count: reps.length, target: { kg, reps, why: '', fresh: false }, sets: reps.map((r, i) => ({ ex, kg, reps: r, at: noon(date) + i })) }] });
const best = (kg: number, reps: number, ex = BENCH, at = noon('2027-01-09')): Bests => ({ [ex]: { ex, kg, reps, at } });
const ctx = (bests: Bests): Context => ({ level: 'intermediate', body: { kg: 75 }, today: '2027-01-10', bests });
const set = (kg: number, reps: number, ex = BENCH) => ({ ex, kg, reps, at: 9 });

describe('records', () => {
  const past = pastSets([day('2027-01-01')], {}, BENCH);
  it('spots a heavier set and more reps, once', () => {
    expect(setPr(set(62.5, 5), past)?.kind).toBe('weight');
    expect(setPr(set(60, 9), past)?.kind).toBe('rep');
    expect(setPr(set(60, 8), past)).toBeNull();
    expect(setPr(set(62.5, 5), past, [set(62.5, 5)])).toBeNull();
  });
  it('does not call an easy lighter set a record', () => {
    expect(setPr(set(50, 9), past)).toBeNull();
    expect(setPr(set(80, 8), pastSets([], best(100, 5), BENCH))).toBeNull();
  });
  it('never counts a first time, unless a PR was typed in to beat', () => {
    expect(setPr(set(100, 5), [])).toBeNull();
    expect(setPr(set(102.5, 1), pastSets([], best(100, 5), BENCH))?.text).toBe('102.5 kg, up from 100');
  });
  it('treats less help as better on assisted pull-ups', () => {
    const ex = 'v4-assisted-pull-up';
    expect(setPr(set(27.5, 8, ex), pastSets([], best(30, 8, ex), ex))?.kind).toBe('weight');
    expect(setPr(set(35, 8, ex), pastSets([], best(30, 8, ex), ex))).toBeNull();
  });
  it('lists one record per lift, whichever is better', () => {
    expect(sessionPrs(day('2027-01-04', 65), [day('2027-01-01')], {})).toHaveLength(1);
    expect(records([day('2027-01-01')], best(100, 5))).toMatchObject([{ kg: 100, reps: 5, typed: true }]);
    expect(records([day('2027-01-01', 110)], best(100, 5))).toMatchObject([{ kg: 110, typed: false }]);
  });
});

describe('a typed-in PR', () => {
  it('sets a starting weight that is hard but doable', () => {
    const t = nextTarget(getEx(BENCH), 3, [], ctx(best(100, 5)));
    expect(t.why).toBe('From your PR, 100 kg × 5.');
    expect(t.kg % 2.5).toBe(0);
    expect(t.kg).toBeGreaterThanOrEqual(75);
    expect(epley(t.kg, t.reps[0]!)).toBeLessThan(epley(100, 5));
  });
  it('never starts above the PR itself, for any sane entry', () => {
    for (const id of [BENCH, 'Barbell_Squat', 'Pullups', 'Side_Lateral_Raise', 'Plank', 'Goblet_Squat']) for (const kg of [0, 2.5, 20, 60, 140]) for (const reps of [1, 5, 12, 40]) {
      const t = nextTarget(getEx(id), 3, [], ctx(best(kg, reps, id)));
      expect(t.kg, `${id} ${kg}x${reps}`).toBeLessThanOrEqual(kg);
      expect(t.kg).toBeGreaterThanOrEqual(0);
      t.reps.forEach((r) => expect(r).toBeGreaterThanOrEqual(1));
    }
  });
  it('also informs related lifts', () => {
    expect(nextTarget(getEx(INCLINE), 3, [], ctx(best(100, 5))).kg).toBeGreaterThan(nextTarget(getEx(INCLINE), 3, [], ctx({})).kg);
  });
  it('beats older sessions, and gives way to newer ones', () => {
    expect(nextTarget(getEx(BENCH), 3, [day('2027-01-05', 40)], ctx(best(100, 5))).kg).toBeGreaterThan(70);
    expect(nextTarget(getEx(BENCH), 3, [day('2027-01-08', 40)], ctx(best(100, 5, BENCH, noon('2027-01-02')))).kg).toBe(40);
  });
  it('shows in size but never as training', () => {
    expect(muscleStrength([], best(100, 5), '2027-01-10', { kg: 75 }).chest).toBeGreaterThan(0.9);
    expect(fatigueLoad([], noon('2027-01-10')).chest).toBe(0);
  });
});

describe('strength and recovery', () => {
  it('scales by body weight and sex', () => {
    const e = getEx(BENCH), s = set(60, 5);
    expect(strengthMark(e, s, { kg: 60, sex: 'male' })).toBeGreaterThan(strengthMark(e, s, { kg: 90, sex: 'male' }));
    expect(strengthMark(e, s, { kg: 60, sex: 'female' })).toBeGreaterThan(strengthMark(e, s, { kg: 60, sex: 'male' }));
  });
  it('goes from tired to ready in 72 hours', () => {
    const at = (h: number) => recoveryOf(fatigueLoad([day('2027-01-04')], noon('2027-01-04') + h * 3_600_000).chest);
    expect([at(1), at(50), at(73)]).toEqual(['tired', 'recovering', 'ready']);
    expect(lastTrained([day('2027-01-04'), day('2027-01-02')], 'chest')).toBe('2027-01-04');
    expect(lastTrained([day('2027-01-04')], 'quads')).toBeNull();
  });
});
