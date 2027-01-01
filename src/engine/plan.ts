import { EXERCISES, fitsKit, fitsLevel, getEx, hash01 } from './catalog';
import { addDays, weekday } from './dates';
import { MUSCLES, type Block, type Days, type Exercise, type Muscle, type Pattern, type Plan, type PlanSession, type Profile } from './types';

export const WEEKS_PER_BLOCK = 4;

interface Slot { m: Muscle; p?: Pattern[]; c?: boolean; s: number }
const slot = (m: Muscle, s: number, p?: Pattern[], c?: boolean): Slot => ({ m, s, p, c });

const push: Pattern[] = ['hPush'];
const press: Pattern[] = ['vPush'];
const row: Pattern[] = ['hPull'];
const pull: Pattern[] = ['vPull'];
const hinge: Pattern[] = ['hinge'];
const squat: Pattern[] = ['squat'];
const lunge: Pattern[] = ['lunge'];

/** The first slot of each session is the main lift. Order runs heavy to light. */
const TEMPLATES: Record<Days, { name: string; slots: Slot[] }[]> = {
  3: [
    { name: 'Full Body I', slots: [slot('quads', 3, squat, true), slot('chest', 3, push, true), slot('upperBack', 3, row, true), slot('hamstrings', 3), slot('sideDelts', 3), slot('triceps', 2), slot('core', 2)] },
    { name: 'Full Body II', slots: [slot('glutes', 3, hinge, true), slot('frontDelts', 3, press, true), slot('midBack', 3, pull, true), slot('quads', 2, lunge, true), slot('rearDelts', 3), slot('biceps', 2), slot('calves', 3)] },
    { name: 'Full Body III', slots: [slot('hamstrings', 3, hinge, true), slot('chest', 3, push, true), slot('midBack', 3, undefined, true), slot('sideDelts', 2), slot('forearms', 3), slot('calves', 3), slot('core', 2)] },
  ],
  4: [
    { name: 'Upper I', slots: [slot('chest', 4, push, true), slot('upperBack', 4, row, true), slot('frontDelts', 3, press, true), slot('midBack', 3, pull, true), slot('sideDelts', 3), slot('triceps', 2), slot('biceps', 2)] },
    { name: 'Lower I', slots: [slot('quads', 4, squat, true), slot('hamstrings', 3, hinge, true), slot('quads', 3), slot('calves', 4), slot('core', 3), slot('forearms', 2)] },
    { name: 'Upper II', slots: [slot('midBack', 4, pull, true), slot('chest', 3, push, true), slot('upperBack', 3, row, true), slot('rearDelts', 3), slot('sideDelts', 3), slot('biceps', 2), slot('triceps', 2)] },
    { name: 'Lower II', slots: [slot('glutes', 3, hinge, true), slot('quads', 3, lunge, true), slot('hamstrings', 3), slot('lowerBack', 2), slot('calves', 4), slot('core', 3), slot('forearms', 2)] },
  ],
  5: [
    { name: 'Push', slots: [slot('chest', 4, push, true), slot('frontDelts', 3, press, true), slot('chest', 3), slot('sideDelts', 3), slot('triceps', 3)] },
    { name: 'Pull', slots: [slot('midBack', 4, pull, true), slot('upperBack', 3, row, true), slot('rearDelts', 3), slot('biceps', 3), slot('forearms', 3)] },
    { name: 'Legs', slots: [slot('quads', 4, squat, true), slot('hamstrings', 3, hinge, true), slot('quads', 3), slot('calves', 4), slot('core', 3)] },
    { name: 'Upper', slots: [slot('upperBack', 3, row, true), slot('chest', 3, push, true), slot('midBack', 3, pull, true), slot('sideDelts', 3), slot('rearDelts', 2), slot('triceps', 2), slot('biceps', 2)] },
    { name: 'Lower', slots: [slot('glutes', 3, hinge, true), slot('quads', 3, lunge, true), slot('hamstrings', 3), slot('lowerBack', 2), slot('calves', 4), slot('core', 3)] },
  ],
  6: [
    { name: 'Push I', slots: [slot('chest', 4, push, true), slot('frontDelts', 3, press, true), slot('chest', 3), slot('sideDelts', 3), slot('triceps', 3)] },
    { name: 'Pull I', slots: [slot('midBack', 4, pull, true), slot('upperBack', 3, row, true), slot('rearDelts', 3), slot('biceps', 3), slot('forearms', 2)] },
    { name: 'Legs I', slots: [slot('quads', 4, squat, true), slot('hamstrings', 3, hinge, true), slot('quads', 3), slot('calves', 4), slot('core', 3)] },
    { name: 'Push II', slots: [slot('frontDelts', 3, press, true), slot('chest', 3, push, true), slot('sideDelts', 4), slot('triceps', 3), slot('core', 2)] },
    { name: 'Pull II', slots: [slot('upperBack', 4, row, true), slot('midBack', 3, pull, true), slot('rearDelts', 3), slot('biceps', 3), slot('forearms', 2)] },
    { name: 'Legs II', slots: [slot('glutes', 3, hinge, true), slot('quads', 3, lunge, true), slot('hamstrings', 3), slot('calves', 4), slot('lowerBack', 2)] },
  ],
};

const SMALL = new Set<Muscle>(['frontDelts', 'sideDelts', 'rearDelts', 'biceps', 'triceps', 'forearms', 'lowerBack', 'calves', 'core']);
/** Hard ceiling. The balancer aims two sets lower. */
export const MAX_WEEKLY_SETS = 24;
/** Hard ceiling per session. The balancer aims two sets lower. */
export const MAX_SESSION_SETS = 26;

/** Weekly set-credit floor per muscle. Programming choices, kept in one place. */
export function weeklyFloor(m: Muscle, p: Profile): number {
  const big = { beginner: 6, intermediate: 8, advanced: 10 }[p.level];
  const small = { beginner: 4, intermediate: 5, advanced: 6 }[p.level];
  const goal = p.goal === 'bulk' ? 1 : p.goal === 'cut' ? -1 : 0;
  // Hinges and rows already tax the lower back, so its floor stays modest.
  if (m === 'lowerBack') return p.level === 'beginner' ? 4 : 5;
  const base = (SMALL.has(m) ? small : big) + goal;
  return Math.max(4, p.days === 3 ? Math.min(base, SMALL.has(m) ? 5 : 7) : base);
}

/** Best set credit any exercise in this kit can give a muscle: 1, 0.5 or 0. */
export function coverage(m: Muscle, p: Profile, banned: readonly string[] = []): number {
  let best = 0;
  for (const e of EXERCISES) if (fitsKit(e, p.kit) && fitsLevel(e, p.level) && !banned.includes(e.id)) best = Math.max(best, e.credit[m] ?? 0);
  return best;
}

export function weeklyCredits(sessions: readonly PlanSession[]): Record<Muscle, number> {
  const t = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;
  for (const s of sessions) for (const x of s.slots) {
    const c = getEx(x.ex).credit;
    for (const m of MUSCLES) t[m] += (c[m] ?? 0) * x.sets;
  }
  return t;
}

const sessionSets = (s: PlanSession) => s.slots.reduce((n, x) => n + x.sets, 0);

interface Pick { profile: Profile; seed: string; block: number; used: Set<string>; recent: Map<string, number>; banned: readonly string[] }

function score(e: Exercise, want: Slot, key: string, c: Pick): number {
  const main = key.endsWith('.0');
  let n = hash01(`${c.seed}|${c.block}|${key}|${e.id}`) * 12 - (e.tier - 1) * 14;
  const age = c.recent.get(e.id);
  if (age === 1) n -= 120;
  else if (age === 2) n -= 45;
  else if (age === 3) n -= 15;
  if (e.primary === want.m) n += 20;
  if (c.profile.kit === 'dumbbells' && e.equip === 'dumbbell') n += 25;
  if (c.profile.kit === 'cables' && e.equip === 'cable') n += 25;
  if (c.profile.kit === 'gym') {
    if (e.equip === 'bodyweight' && e.bw !== 1) n -= 30;
    // Lead each session with the lift that loads best.
    if (main) n += e.equip === 'barbell' ? (c.profile.level === 'beginner' ? 6 : 16) : e.equip === 'machine' ? 10 : 0;
  }
  if (c.profile.level === 'beginner' && e.bw === 1) n -= 25;
  return n;
}

/** Strict match first, then relax the slot one rule at a time. Repeating a lift within a week is the last resort, and never in one session. */
function choose(want: Slot, key: string, c: Pick, inSession: readonly string[]): Exercise | null {
  const pool = EXERCISES.filter((e) => fitsKit(e, c.profile.kit) && fitsLevel(e, c.profile.level) && !c.banned.includes(e.id) && !inSession.includes(e.id));
  const fresh = pool.filter((e) => !c.used.has(e.id));
  const pat = (e: Exercise) => !want.p || want.p.includes(e.pattern);
  const comp = (e: Exercise) => want.c === undefined || e.compound === want.c;
  const tries: [Exercise[], (e: Exercise) => boolean][] = [
    [fresh, (e) => e.primary === want.m && pat(e) && comp(e)],
    [fresh, (e) => e.primary === want.m && comp(e)],
    [fresh, (e) => e.primary === want.m],
    [fresh, (e) => e.credit[want.m] === 1],
    [fresh, (e) => (e.credit[want.m] ?? 0) > 0],
    [pool, (e) => e.primary === want.m],
    [pool, (e) => (e.credit[want.m] ?? 0) > 0],
  ];
  for (const [list, ok] of tries) {
    const hits = list.filter(ok);
    if (hits.length) return hits.reduce((a, b) => (score(b, want, key, c) > score(a, want, key, c) ? b : a));
  }
  return null;
}

/**
 * Hill-climbs set counts (and, if needed, adds or trades an exercise) until every trainable
 * muscle clears its weekly floor, none passes the cap and no session runs long.
 */
function balance(sessions: PlanSession[], c: Pick): void {
  const p = c.profile;
  const cover = Object.fromEntries(MUSCLES.map((m) => [m, coverage(m, p, c.banned)])) as Record<Muscle, number>;
  const floor = (m: Muscle) => (cover[m] === 1 ? weeklyFloor(m, p) : cover[m] > 0 ? 3 : 0);
  const cost = () => {
    const t = weeklyCredits(sessions);
    let n = 0;
    for (const m of MUSCLES) n += Math.max(0, floor(m) - t[m]) ** 2 * 10 + Math.max(0, t[m] - (MAX_WEEKLY_SETS - 2)) ** 2 * 10;
    for (const s of sessions) n += Math.max(0, sessionSets(s) - (MAX_SESSION_SETS - 2)) ** 2 * 4 + sessionSets(s) * 0.02;
    return n;
  };
  for (let guard = 0; guard < 80; guard++) {
    const base = cost();
    let best = base - 0.5, apply: (() => void) | null = null;
    const attempt = (run: () => void, undo: () => void) => {
      run();
      const n = cost();
      undo();
      if (n < best) { best = n; apply = run; }
    };
    const t = weeklyCredits(sessions);
    for (const s of sessions) for (const x of s.slots) {
      if (x.sets < (x.main ? 5 : 4)) attempt(() => { x.sets++; }, () => { x.sets--; });
      if (x.sets > 2) attempt(() => { x.sets--; }, () => { x.sets++; });
      for (const y of s.slots) if (x !== y && x.sets < 4 && y.sets > 2) attempt(() => { x.sets++; y.sets--; }, () => { x.sets--; y.sets++; });
    }
    if (!apply) {
      for (const m of MUSCLES.filter((k) => t[k] < floor(k))) for (const [i, s] of sessions.entries()) {
        const key = `${i}.${s.slots.length}`;
        const e = s.slots.length < 8 ? choose(slot(m, 2, undefined, SMALL.has(m) ? false : undefined), key, c, s.slots.map((x) => x.ex)) : null;
        // Or trade a lift for a close relative that also trains the muscle that is short.
        for (const x of s.slots) {
          const from = getEx(x.ex);
          for (const r of EXERCISES) {
            if (r.primary !== from.primary || r.pattern !== from.pattern || (r.credit[m] ?? 0) <= (from.credit[m] ?? 0) || c.used.has(r.id) || c.banned.includes(r.id)
              || c.recent.get(r.id) === 1 || !fitsKit(r, p.kit) || !fitsLevel(r, p.level)) continue;
            const old = x.ex;
            attempt(() => { x.ex = r.id; c.used.add(r.id); c.used.delete(old); }, () => { x.ex = old; c.used.delete(r.id); c.used.add(old); });
          }
        }
        if (!e || c.used.has(e.id)) continue;
        attempt(() => { s.slots.push({ key, muscle: m, ex: e.id, sets: 2, main: false }); c.used.add(e.id); }, () => { s.slots.pop(); c.used.delete(e.id); });
        // Or trade out the last accessory for a muscle that has sets to spare.
        for (const x of s.slots) {
          const now = getEx(x.ex), twin = sessions.some((o) => o.slots.some((y) => y !== x && getEx(y.ex).pattern === now.pattern));
          if (x.main || !twin || t[x.muscle] - (getEx(x.ex).credit[x.muscle] ?? 0) * x.sets < floor(x.muscle)) continue;
          const old = { ...x };
          attempt(() => { Object.assign(x, { muscle: m, ex: e.id, sets: 3 }); c.used.add(e.id); c.used.delete(old.ex); }, () => { Object.assign(x, old); c.used.delete(e.id); c.used.add(old.ex); });
        }
      }
    }
    if (!apply) return;
    (apply as () => void)();
  }
}

export function buildBlock(profile: Profile, seed: string, index: number, previous: readonly Block[], banned: readonly string[] = []): Block {
  const recent = new Map<string, number>();
  for (const b of previous) {
    const age = index - b.index;
    if (age < 1 || age > 3) continue;
    for (const s of b.sessions) for (const x of s.slots) recent.set(x.ex, Math.min(age, recent.get(x.ex) ?? 9));
  }
  const c: Pick = { profile, seed, block: index, used: new Set(), recent, banned };
  const sets = (s: number) => Math.max(2, s + (profile.level === 'beginner' ? -1 : 0));
  const templates = TEMPLATES[profile.days];
  const sessions: PlanSession[] = templates.map((t) => ({ name: t.name, slots: [] }));
  // Fill main slots across the whole week first so the best compound lifts go where they matter.
  const order = templates.flatMap((t, i) => t.slots.map((s, j) => ({ i, j, s }))).sort((a, b) => a.j - b.j || a.i - b.i);
  for (const { i, j, s } of order) {
    const key = `${i}.${j}`;
    const e = choose(s, key, c, sessions[i]!.slots.map((x) => x.ex));
    if (!e) continue;
    c.used.add(e.id);
    sessions[i]!.slots.push({ key, muscle: s.m, ex: e.id, sets: sets(s.s), main: j === 0 });
  }
  balance(sessions, c);
  return { index, sessions };
}

const OFFSETS: Record<Days, number[]> = { 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };

/** Day one of the plan is always a training day, so the app opens on a quest right after setup. */
export function createPlan(profile: Profile, start: string, seed: string, banned: string[] = []): Plan {
  return {
    start, seed, done: 0, banned,
    trainDays: OFFSETS[profile.days].map((n) => weekday(addDays(start, n))).sort(),
    blocks: [buildBlock(profile, seed, 0, [], banned)],
  };
}

export const perBlock = (p: Profile) => p.days * WEEKS_PER_BLOCK;
export const blockIndex = (plan: Plan, p: Profile) => Math.floor(plan.done / perBlock(p));
export const weekInBlock = (plan: Plan, p: Profile) => Math.floor((plan.done % perBlock(p)) / p.days) + 1;

/** Returns the plan with the current block generated, rotating when the previous block is finished. */
export function withCurrentBlock(plan: Plan, p: Profile): Plan {
  const i = blockIndex(plan, p);
  if (plan.blocks.some((b) => b.index === i)) return plan;
  return { ...plan, blocks: [...plan.blocks.slice(-3), buildBlock(p, plan.seed, i, plan.blocks, plan.banned)] };
}

export function nextSession(plan: Plan, p: Profile): PlanSession {
  const b = plan.blocks.find((x) => x.index === blockIndex(plan, p));
  const s = b?.sessions[plan.done % p.days];
  if (!s) throw new Error('Plan has no current block');
  return s;
}
