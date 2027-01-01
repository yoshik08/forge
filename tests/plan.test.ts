import { describe, expect, it } from 'vitest';
import { EXERCISES, findEx, fitsKit, getEx } from '../src/engine/catalog';
import { buildBlock, blockIndex, coverage, createPlan, MAX_SESSION_SETS, MAX_WEEKLY_SETS, nextSession, perBlock, weeklyCredits, weeklyFloor, weekInBlock, withCurrentBlock } from '../src/engine/plan';
import { MUSCLES, type Block, type Profile } from '../src/engine/types';

const profiles: Profile[] = [];
for (const goal of ['cut', 'bulk', 'recomp'] as const) for (const days of [3, 4, 5, 6] as const)
  for (const kit of ['gym', 'dumbbells', 'cables', 'bodyweight'] as const) for (const level of ['beginner', 'intermediate', 'advanced'] as const)
    profiles.push({ goal, days, kit, level });
const label = (p: Profile) => `${p.goal}/${p.days}d/${p.kit}/${p.level}`;
const chain = (p: Profile, n: number): Block[] => {
  const out: Block[] = [];
  for (let i = 0; i < n; i++) out.push(buildBlock(p, 'seed', i, out));
  return out;
};
const ids = (b: Block) => b.sessions.flatMap((s) => s.slots.map((x) => x.ex));

describe('exercise data', () => {
  it('gives every exercise three cues, a tempo, a pattern and a full-credit primary muscle', () => {
    for (const e of EXERCISES) {
      expect(e.cues, e.id).toHaveLength(3);
      expect(e.tempo, e.id).toMatch(/^\d-\d-\d-\d$/);
      expect(e.credit[e.primary], e.id).toBe(1);
    }
  });
  it('never ships an image path from the source dataset', () => {
    expect(JSON.stringify(EXERCISES)).not.toMatch(/\.(jpe?g|png|gif)|images/i);
  });
});

describe('rotation and balance', () => {
  it.each(profiles.map((p) => [label(p), p] as const))('%s stays balanced for four blocks', (_, p) => {
    for (const b of chain(p, 4)) {
      const total = weeklyCredits(b.sessions);
      for (const m of MUSCLES) {
        const best = coverage(m, p);
        if (best === 1) expect(total[m], `${m} floor`).toBeGreaterThanOrEqual(weeklyFloor(m, p));
        else if (best > 0) expect(total[m], `${m} indirect`).toBeGreaterThanOrEqual(1.5);
        expect(total[m], `${m} cap`).toBeLessThanOrEqual(MAX_WEEKLY_SETS);
      }
      for (const s of b.sessions) {
        const sets = s.slots.reduce((n, x) => n + x.sets, 0);
        expect(sets, s.name).toBeLessThanOrEqual(MAX_SESSION_SETS);
        expect(sets, s.name).toBeGreaterThanOrEqual(8);
        expect(new Set(s.slots.map((x) => x.ex)).size, 'no repeat inside a session').toBe(s.slots.length);
        for (const x of s.slots) expect(fitsKit(getEx(x.ex), p.kit)).toBe(true);
      }
    }
  });
  it('does not repeat an exercise within a week when equipment allows it', () => {
    for (const p of profiles.filter((x) => x.kit === 'gym' || x.kit === 'dumbbells')) for (const b of chain(p, 3)) expect(new Set(ids(b)).size, label(p)).toBe(ids(b).length);
  });
  it('changes most of a full-gym plan in the next block', () => {
    for (const p of profiles.filter((x) => x.kit === 'gym')) {
      const bs = chain(p, 4);
      for (let i = 1; i < 4; i++) {
        const before = new Set(ids(bs[i - 1]!)), now = ids(bs[i]!);
        expect(now.filter((x) => !before.has(x)).length / now.length, label(p)).toBeGreaterThanOrEqual(0.7);
      }
    }
  });
  it('covers every movement direction each week in a full gym', () => {
    for (const p of profiles.filter((x) => x.kit === 'gym')) {
      const have = new Set(ids(chain(p, 1)[0]!).map((x) => getEx(x).pattern));
      for (const k of ['hPush', 'vPush', 'hPull', 'vPull', 'hinge', 'squat', 'lunge'] as const) expect(have.has(k), `${label(p)} ${k}`).toBe(true);
    }
  });
  it('never picks a permanently removed exercise', () => {
    const p: Profile = { goal: 'bulk', days: 4, kit: 'gym', level: 'intermediate' };
    const gone = ids(buildBlock(p, 's', 0, []));
    expect(ids(buildBlock(p, 's', 0, [], gone)).some((x) => gone.includes(x))).toBe(false);
  });
});

describe('plan queue', () => {
  const p: Profile = { goal: 'recomp', days: 3, kit: 'gym', level: 'beginner' };
  it('opens with a training day and is reproducible', () => {
    const a = createPlan(p, '2027-01-01', 'x');
    expect(a).toEqual(createPlan(p, '2027-01-01', 'x'));
    expect(a.trainDays).toContain(5);
    expect(a.trainDays).toHaveLength(3);
  });
  it('walks sessions in order and rotates after four weeks', () => {
    let plan = createPlan(p, '2027-01-01', 'x');
    expect(nextSession(plan, p).name).toBe('Full Body I');
    plan = withCurrentBlock({ ...plan, done: 4 }, p);
    expect(nextSession(plan, p).name).toBe('Full Body II');
    expect(weekInBlock(plan, p)).toBe(2);
    plan = withCurrentBlock({ ...plan, done: perBlock(p) }, p);
    expect(blockIndex(plan, p)).toBe(1);
    expect(plan.blocks).toHaveLength(2);
    expect(findEx(nextSession(plan, p).slots[0]!.ex)).toBeDefined();
  });
});
