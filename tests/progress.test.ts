import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { addDays } from '../src/engine/dates';
import { clearGates, gateProgress, monday, penaltyMoves, refreshGates, type GateContext } from '../src/engine/gates';
import { completion, extendStreak, HUNTER_RANK_AT, hunterStats, levelFor, newStreak, recoveryShare, repairStreak, sessionPrs, sessionXp, setPr, settleStreak, XP, xpToNext } from '../src/engine/progress';
import { createPlan } from '../src/engine/plan';
import { MUSCLE_RANK_AT, muscleScores, WEIGHTS } from '../src/engine/ranks';
import { findEx } from '../src/engine/catalog';
import type { Profile, Session } from '../src/engine/types';

const BENCH = 'Barbell_Bench_Press_-_Medium_Grip', SQUAT = 'Barbell_Squat';
const noon = (d: string) => new Date(`${d}T12:00:00`).getTime();
const day = (date: string, ex = BENCH, kg = 60, reps = [8, 8, 8], count = reps.length): Session => ({
  id: date + ex, date, name: 't', n: 0, kind: 'quest', finishedAt: noon(date),
  items: [{ key: 'a', ex, count, target: { kg, reps, why: '', fresh: false }, sets: reps.map((r, i) => ({ ex, kg, reps: r, at: noon(date) + i })) }],
});

describe('levels', () => {
  it('uses the published curve', () => {
    expect(xpToNext(1)).toBe(200);
    expect(levelFor(0)).toEqual({ level: 1, into: 0, need: 200, rank: 0 });
    expect(levelFor(199).level).toBe(1);
    expect(levelFor(200)).toMatchObject({ level: 2, into: 0 });
    expect(levelFor(3600)).toMatchObject({ level: 10, into: 0, rank: 1 });
  });
  it('never goes down as XP goes up', () => {
    let last = 0;
    for (let xp = 0; xp < 60_000; xp += 137) { const l = levelFor(xp).level; expect(l).toBeGreaterThanOrEqual(last); last = l; }
  });
});

describe('personal records', () => {
  const past = day('2027-01-01').items[0]!.sets;
  const set = (kg: number, reps: number) => ({ ex: BENCH, kg, reps, at: 9 });
  it('spots weight and rep records, and nothing else', () => {
    expect(setPr(set(62.5, 5), past)?.kind).toBe('weight');
    expect(setPr(set(60, 9), past)?.kind).toBe('rep');
    expect(setPr(set(60, 8), past)).toBeNull();
    expect(setPr(set(50, 9), past)?.kind).toBe('rep');
  });
  it('never counts a first time, and counts each record once a day', () => {
    expect(setPr(set(100, 5), [])).toBeNull();
    expect(setPr(set(62.5, 5), past, [set(62.5, 5)])).toBeNull();
  });
  it('treats less help as a record on assisted pull-ups', () => {
    const ex = 'v4-assisted-pull-up', old = [{ ex, kg: 30, reps: 8, at: 1 }];
    expect(setPr({ ex, kg: 27.5, reps: 8, at: 2 }, old)?.kind).toBe('weight');
    expect(setPr({ ex, kg: 35, reps: 8, at: 2 }, old)).toBeNull();
  });
  it('finds a volume record when no single set is one', () => {
    expect(sessionPrs(day('2027-01-04', BENCH, 60, [8, 8, 8, 8]), [day('2027-01-01')], 70)).toMatchObject([{ kind: 'volume' }]);
  });
});

describe('session XP', () => {
  it('adds sets, tonnage and the quest bonus', () => {
    // 3 sets = 30, 1,440 kg = 14, full quest = 100
    expect(sessionXp(day('2027-01-01'), [], 0)).toEqual({ sets: 30, tonnage: 14, quest: 100, pr: 0, streak: 0, total: 144 });
  });
  it('multiplies the lift that set a record and adds a capped streak bonus', () => {
    const pr = [{ ex: BENCH, kind: 'weight' as const, text: '' }];
    expect(sessionXp(day('2027-01-01'), pr, 0).pr).toBe(22);
    expect(sessionXp(day('2027-01-01'), [], 5).streak).toBe(14);
    expect(sessionXp(day('2027-01-01'), [], 500).streak).toBe(Math.round(144.4 * XP.streakCap));
  });
  it('halves the quest bonus when a quest ends early and caps tonnage', () => {
    expect(sessionXp(day('2027-01-01', BENCH, 60, [8], 3), [], 0).quest).toBe(50);
    expect(sessionXp(day('2027-01-01', BENCH, 300, Array(10).fill(20)), [], 0).tonnage).toBe(XP.tonnageCap);
  });
});

describe('streak', () => {
  const p: Profile = { goal: 'bulk', days: 3, kit: 'gym', level: 'beginner' };
  const plan = createPlan(p, '2027-01-04', 's'); // Monday, Wednesday, Friday
  const run = (done: string[], today: string, count = done.length) => settleStreak({ ...newStreak('2027-01-04'), count }, plan, done.map((d) => day(d)), today);
  it('holds while every scheduled day is covered, even a day late', () => {
    expect(run(['2027-01-04', '2027-01-07', '2027-01-08'], '2027-01-11')).toMatchObject({ count: 3, pending: null });
  });
  it('lets one extra session cover the next scheduled day', () => {
    expect(run(['2027-01-04', '2027-01-05'], '2027-01-08')).toMatchObject({ count: 2, pending: null });
  });
  it('holds the first miss for a Penalty Quest, then ends the streak on the second', () => {
    expect(run(['2027-01-04'], '2027-01-08')).toMatchObject({ count: 1, pending: '2027-01-06' });
    expect(run(['2027-01-04'], '2027-01-11')).toMatchObject({ count: 0, pending: null });
  });
  it('a Penalty Quest keeps the count; training without it starts over', () => {
    const missed = { ...newStreak('2027-01-04'), count: 6, best: 6, pending: '2027-01-06' };
    expect(extendStreak(repairStreak(missed), true).count).toBe(7);
    expect(extendStreak(missed, true)).toMatchObject({ count: 1, best: 6 });
  });
  it('does not end anything on rest days or an unfinished today', () => {
    expect(run(['2027-01-04'], '2027-01-06')).toMatchObject({ count: 1, pending: null });
  });
});

describe('five stats', () => {
  const p: Profile = { goal: 'bulk', days: 3, kit: 'gym', level: 'beginner' }, plan = createPlan(p, '2027-01-04', 's');
  it('stay between 0 and 100 and start at zero', () => {
    const today = '2027-01-04', base = { plan, today, body: {}, streak: newStreak(today) };
    expect(hunterStats({ ...base, history: [], scores: muscleScores([], today, {}), nutrition: 0 })).toEqual({ STR: 0, END: 0, AGI: 0, VIT: 0, DISC: 0 });
    const h = Array.from({ length: 20 }, (_, i) => day(addDays(today, -i), SQUAT, 300, Array(12).fill(10)));
    for (const v of Object.values(hunterStats({ ...base, history: h, scores: muscleScores(h, today, {}), nutrition: 1, streak: { ...newStreak(today), count: 99 } }))) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); }
  });
  it('reads recovery and completion from real dates', () => {
    expect(recoveryShare([day('2027-01-04'), day('2027-01-06')], '2027-01-07')).toBe(1);
    expect(recoveryShare([day('2027-01-04'), day('2027-01-05')], '2027-01-07')).toBe(0.5);
    expect(completion(plan, [day('2027-01-04')], '2027-01-07')).toBe(0.5);
  });
});

describe('Dungeon Gates', () => {
  const p: Profile = { goal: 'bulk', days: 3, kit: 'gym', level: 'beginner' }, plan = createPlan(p, '2026-12-07', 's');
  const ctx = (today: string, history: Session[]): GateContext => ({ today, history, plan, profile: p, body: { kg: 70 }, scores: muscleScores(history, today, { kg: 70 }), proteinDays: [], hasDiet: false });
  const three = [-21, -19, -14, -12, -7, -5].map((n) => day(addDays('2027-02-01', n), SQUAT, 100, [5, 5, 5]));
  it('opens a Red Gate at +5% of the last three weeks, and only with three weeks of data', () => {
    const g = refreshGates([], ctx('2027-02-01', three)).find((x) => x.kind === 'red')!;
    expect(g.text).toBe('+5% squat volume over 3 weeks');
    expect(g.goal).toBe(Math.ceil(6 * 1500 * 1.05));
    expect(refreshGates([], ctx('2027-02-01', three.slice(4))).some((x) => x.kind === 'red')).toBe(false);
  });
  it('clears once, on real progress, and keeps its reward', () => {
    const open = refreshGates([], ctx('2027-02-01', three));
    const more = [...three, ...[0, 2, 4].map((n) => day(addDays('2027-02-01', n), SQUAT, 120, Array(6).fill(5)))];
    const c = ctx('2027-02-05', more), first = clearGates(open, c);
    expect(first.cleared.map((g) => g.title)).toContain('Red Gate');
    expect(first.cleared.find((g) => g.kind === 'red')!.award!.aura).toBe('vortex');
    expect(clearGates(first.gates, c).cleared).toHaveLength(0);
  });
  it('does not duplicate gates, and drops ones that closed unfinished', () => {
    const a = refreshGates([], ctx('2027-02-01', three)), b = refreshGates(a, ctx('2027-02-03', three));
    expect(b.map((g) => g.id)).toEqual(a.map((g) => g.id));
    expect(refreshGates(a, ctx('2027-02-09', three)).some((g) => g.id.startsWith('w-2027-02-01'))).toBe(false);
  });
  it('asks only for what the rest of the week allows', () => {
    const late = createPlan(p, '2027-02-05', 's'), c = { ...ctx('2027-02-05', []), plan: late };
    expect(refreshGates([], c).find((g) => g.title === 'Full Clear')!.goal).toBe(2);
    expect(gateProgress(refreshGates([], c)[0]!, c)).toBe(0);
    expect(monday('2027-02-07')).toBe('2027-02-01');
  });
  it('sizes the monthly gate by the scheduled days left, or waits for the next cycle', () => {
    const at = (start: string) => refreshGates([], { ...ctx(start, []), plan: createPlan(p, start, 's') }).find((g) => g.title === 'Iron Month');
    expect(at('2027-01-04')).toMatchObject({ goal: 11, to: '2027-01-31' }); // 12 scheduled days
    expect(at('2027-01-27')).toBeUndefined();
  });
  it('builds penalty quests from five different real moves', () => {
    for (let i = 0; i < 30; i++) { const m = penaltyMoves(addDays('2027-01-01', i)); expect(new Set(m).size).toBe(5); m.forEach((x) => expect(findEx(x)).toBeDefined()); }
  });
});

describe('docs/PROGRESSION.md', () => {
  const doc = readFileSync(new URL('../docs/PROGRESSION.md', import.meta.url), 'utf8');
  const row = (name: string) => doc.split('\n').find((l) => l.startsWith(`| ${name} |`))!.split('|').slice(2, -1).map((c) => Number(c.replace(/[,\s]/g, '')));
  it('matches the code', () => {
    expect(row('Score')).toEqual([...MUSCLE_RANK_AT]);
    expect(row('Level')).toEqual([...HUNTER_RANK_AT]);
    const total = (lv: number) => Array.from({ length: lv - 1 }, (_, i) => xpToNext(i + 1)).reduce((a, b) => a + b, 0);
    expect(row('Total XP')).toEqual(HUNTER_RANK_AT.map(total));
    for (const [k, v] of [['Strength', WEIGHTS.strength], ['Weekly volume', WEIGHTS.volume], ['Consistency', WEIGHTS.consistency], ['Overload trend', WEIGHTS.trend]] as const) expect(doc).toContain(`| ${k} | ${Math.round(v * 100)}% |`);
  });
});
