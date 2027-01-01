import { describe, expect, it } from 'vitest';
import { addDays } from '../src/engine/dates';
import { fatigueLoad, fatigueState, MUSCLE_RANK_AT, muscleScores, rankFor, strengthMark, WEIGHTS } from '../src/engine/ranks';
import { getEx } from '../src/engine/catalog';
import { MUSCLES, type Session } from '../src/engine/types';

const BENCH = 'Barbell_Bench_Press_-_Medium_Grip', TODAY = '2027-03-01', body = { kg: 75, sex: 'male' } as const;
const at = (d: string) => new Date(`${d}T12:00:00`).getTime();
const day = (date: string, kg: number, sets = 5, reps = 8, ex = BENCH): Session => ({
  id: date + ex, date, name: 't', n: 0, kind: 'quest', finishedAt: at(date),
  items: [{ key: 'a', ex, count: sets, target: { kg, reps: [], why: '', fresh: false }, sets: Array.from({ length: sets }, (_, i) => ({ ex, kg, reps, at: at(date) + i })) }],
});
const weeks = (n: number, kg: (w: number) => number) => Array.from({ length: n }, (_, w) => [day(addDays(TODAY, -7 * w), kg(w)), day(addDays(TODAY, -7 * w - 3), kg(w))]).flat();

describe('muscle ranks', () => {
  it('weights add up to one and thresholds climb', () => {
    expect(Object.values(WEIGHTS).reduce<number>((a, b) => a + b, 0)).toBeCloseTo(1);
    expect([...MUSCLE_RANK_AT]).toEqual([...MUSCLE_RANK_AT].sort((a, b) => a - b));
    expect(MUSCLE_RANK_AT.map((n) => rankFor(n, MUSCLE_RANK_AT))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
  it('starts everyone at E with an empty log', () => {
    const s = muscleScores([], TODAY, body);
    for (const m of MUSCLES) expect(s[m]).toMatchObject({ score: 0, rank: 0 });
  });
  it('rises with strength, volume and consistency, and only for trained muscles', () => {
    const light = muscleScores(weeks(8, () => 40), TODAY, body), heavy = muscleScores(weeks(8, () => 90), TODAY, body), short = muscleScores(weeks(2, () => 90), TODAY, body);
    expect(heavy.chest.score).toBeGreaterThan(light.chest.score);
    expect(heavy.chest.score).toBeGreaterThan(short.chest.score);
    expect(heavy.chest.consistency).toBe(1);
    expect(heavy.quads.score).toBe(0);
  });
  it('can reach Shadow Monarch, but only with full strength marks', () => {
    expect(muscleScores(weeks(8, (w) => 95 - w), TODAY, body).chest.rank).toBe(7);
    expect(muscleScores(weeks(8, () => 70), TODAY, body).chest.rank).toBeLessThan(6);
  });
  it('fades when training stops', () => {
    const log = weeks(8, () => 90);
    expect(muscleScores(log, addDays(TODAY, 40), body).chest.score).toBeLessThan(muscleScores(log, TODAY, body).chest.score);
  });
  it('scales strength by body weight and sex', () => {
    const e = getEx(BENCH), set = { ex: BENCH, kg: 60, reps: 5, at: 0 };
    expect(strengthMark(e, set, { kg: 60, sex: 'male' })).toBeGreaterThan(strengthMark(e, set, { kg: 90, sex: 'male' }));
    expect(strengthMark(e, set, { kg: 60, sex: 'female' })).toBeGreaterThan(strengthMark(e, set, { kg: 60, sex: 'male' }));
  });
});

describe('72-hour recovery', () => {
  it('goes fatigued, recovering, fresh', () => {
    const log = [day(TODAY, 60)], h = (n: number) => fatigueState(fatigueLoad(log, at(TODAY) + n * 3_600_000).chest);
    expect([h(1), h(50), h(73)]).toEqual(['fatigued', 'recovering', 'fresh']);
  });
});
