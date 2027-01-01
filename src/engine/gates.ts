import { getEx } from './catalog';
import { addDays, fromDay, weekday } from './dates';
import { weeklyFloor } from './plan';
import { DEFAULT_BODY_KG, setE1rm, type MuscleScore } from './ranks';
import { coverage } from './plan';
import { liftVolume } from './progress';
import { MUSCLES, MUSCLE_NAME, type BodyStats, type Muscle, type Pattern, type Plan, type Profile, type Session } from './types';
import { creditsBetween } from './volume';

export type AuraId = 'ember' | 'shards' | 'vortex' | 'crown';
export const AURAS: Record<AuraId, { name: string; how: string }> = {
  ember: { name: 'Ember', how: 'Yours from the start' },
  shards: { name: 'Orbit Shards', how: 'Clear a monthly gate' },
  vortex: { name: 'Vortex', how: 'Clear a Red Gate' },
  crown: { name: 'Crown', how: 'Clear three Red Gates' },
};

export type Metric =
  | { t: 'quests' } | { t: 'sets' } | { t: 'muscle'; m: Muscle } | { t: 'protein' }
  | { t: 'tonnage'; p: Pattern } | { t: 'e1rm'; ex: string };
export interface Gate {
  id: string; kind: 'weekly' | 'monthly' | 'red'; title: string; text: string;
  from: string; to: string; metric: Metric; goal: number; unit: string; xp: number;
  award?: { title?: string; aura?: AuraId }; doneAt?: string;
}
export interface GateContext {
  today: string; history: readonly Session[]; plan: Plan; profile: Profile; body: BodyStats; scores: Record<Muscle, MuscleScore>;
  /** Days on which the protein target was met. Empty until the diet engine has a target. */
  proteinDays: readonly string[]; hasDiet: boolean;
}

export const monday = (day: string): string => addDays(day, -((weekday(day) + 6) % 7));
const RED: [Pattern, string][] = [['squat', 'squat'], ['hPush', 'pressing'], ['hinge', 'hinge'], ['hPull', 'rowing'], ['vPull', 'pulling']];

function tonnage(history: readonly Session[], p: Pattern, from: string, to: string, body: number): number {
  let n = 0;
  for (const s of history) if (s.date >= from && s.date <= to) for (const i of s.items) n += liftVolume(i.sets.filter((x) => getEx(x.ex).pattern === p), body);
  return n;
}
const best1rm = (c: GateContext, ex: string, from: string, to: string) =>
  c.history.filter((s) => s.date >= from && s.date <= to).flatMap((s) => s.items.flatMap((i) => i.sets)).filter((x) => x.ex === ex)
    .reduce((n, x) => Math.max(n, setE1rm(getEx(ex), x, c.body.kg ?? DEFAULT_BODY_KG)), 0);

export function gateProgress(g: Gate, c: GateContext): number {
  const inside = c.history.filter((s) => s.date >= g.from && s.date <= g.to), x = g.metric;
  switch (x.t) {
    case 'quests': return inside.filter((s) => s.kind === 'quest').length;
    case 'sets': return inside.reduce((n, s) => n + s.items.reduce((k, i) => k + i.sets.length, 0), 0);
    case 'muscle': return creditsBetween(inside, g.from, g.to)[x.m];
    case 'protein': return c.proteinDays.filter((d) => d >= g.from && d <= g.to).length;
    case 'tonnage': return Math.round(tonnage(c.history, x.p, g.from, g.to, c.body.kg ?? DEFAULT_BODY_KG));
    case 'e1rm': return Math.round(best1rm(c, x.ex, g.from, g.to) * 10) / 10;
  }
}

function weekly(c: GateContext): Gate[] {
  const from = monday(c.today), to = addDays(from, 6), out: Gate[] = [];
  const start = c.plan.start > from ? c.plan.start : from;
  let due = 0;
  for (let d = start; d <= to; d = addDays(d, 1)) if (c.plan.trainDays.includes(weekday(d))) due++;
  if (due) out.push({ id: `w-${from}-clear`, kind: 'weekly', title: 'Full Clear', text: `Finish ${due} ${due === 1 ? 'quest' : 'quests'} by Sunday`, from, to, metric: { t: 'quests' }, goal: due, unit: 'quests', xp: 200 });
  const weak = MUSCLES.filter((m) => coverage(m, c.profile, c.plan.banned) === 1).sort((a, b) => c.scores[a].score - c.scores[b].score || MUSCLES.indexOf(a) - MUSCLES.indexOf(b))[0];
  if (weak && due >= 2) {
    const goal = Math.ceil(weeklyFloor(weak, c.profile) * Math.min(1, due / c.profile.days) + (due >= c.profile.days ? 1 : 0));
    out.push({ id: `w-${from}-weak`, kind: 'weekly', title: 'Weak Point', text: `${goal} sets for ${MUSCLE_NAME[weak]}, your lowest-ranked muscle`, from, to, metric: { t: 'muscle', m: weak }, goal, unit: 'sets', xp: 150 });
  }
  if (c.hasDiet) out.push({ id: `w-${from}-fuel`, kind: 'weekly', title: 'Supply Run', text: 'Hit your protein target on 5 days', from, to, metric: { t: 'protein' }, goal: 5, unit: 'days', xp: 150 });
  return out;
}

function monthly(c: GateContext): Gate[] {
  // 28-day cycles counted from a fixed Monday, so everyone's gates turn over on the same day.
  const week = Math.round((fromDay(monday(c.today)).getTime() - fromDay('2027-01-04').getTime()) / 604_800_000);
  const from = addDays('2027-01-04', Math.floor(week / 4) * 28), to = addDays(from, 27), out: Gate[] = [];
  let due = 0;
  for (let d = c.plan.start > from ? c.plan.start : from; d <= to; d = addDays(d, 1)) if (c.plan.trainDays.includes(weekday(d))) due++;
  // Joining late in a cycle: wait for the next one instead of asking for the impossible.
  const goal = Math.ceil(due * 0.9);
  if (due >= 6) out.push({ id: `m-${from}-iron`, kind: 'monthly', title: 'Iron Month', text: `Finish ${goal} quests before the gate closes`, from, to, metric: { t: 'quests' }, goal, unit: 'quests', xp: 800, award: { title: 'Iron Will', aura: 'shards' } });
  const count = new Map<string, number>();
  for (const s of c.history) if (s.date >= addDays(from, -28) && s.date < from) for (const i of s.items) for (const x of i.sets) { const e = getEx(x.ex); if (e.compound && e.ref) count.set(x.ex, (count.get(x.ex) ?? 0) + 1); }
  const top = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (top) {
    const was = best1rm(c, top, addDays(from, -28), addDays(from, -1));
    out.push({ id: `m-${from}-limit`, kind: 'monthly', title: 'Limit Break', text: `Raise your estimated 1RM on ${getEx(top).name} by 5%`, from, to, metric: { t: 'e1rm', ex: top }, goal: Math.round(was * 1.05 * 10) / 10, unit: 'kg', xp: 600, award: { title: 'Limit Breaker', aura: 'shards' } });
  }
  return out;
}

function red(c: GateContext, done: number): Gate | null {
  const from = monday(c.today), body = c.body.kg ?? DEFAULT_BODY_KG;
  const was = RED.map(([p, name]) => ({ p, name, n: tonnage(c.history, p, addDays(from, -21), addDays(from, -1), body) })).filter((x) => x.n > 0);
  // Needs three full weeks of training to measure against.
  const weeks = [1, 2, 3].filter((w) => c.history.some((s) => s.kind !== 'penalty' && s.date >= addDays(from, -7 * w) && s.date < addDays(from, -7 * (w - 1)))).length;
  const pick = was[done % Math.max(1, was.length)];
  if (!pick || weeks < 3) return null;
  return {
    id: `r-${from}-${pick.p}`, kind: 'red', title: 'Red Gate', text: `+5% ${pick.name} volume over 3 weeks`, from, to: addDays(from, 20),
    metric: { t: 'tonnage', p: pick.p }, goal: Math.ceil(pick.n * 1.05), unit: 'kg', xp: 1000, award: { title: done >= 2 ? 'Gate Sovereign' : 'Red Gate Survivor', aura: done >= 2 ? 'crown' : 'vortex' },
  };
}

/** Opens the gates for this week and month, keeps running ones, and drops those that closed unfinished. */
export function refreshGates(gates: readonly Gate[], c: GateContext): Gate[] {
  const keep = gates.filter((g) => g.doneAt || g.to >= c.today);
  const have = new Set(keep.map((g) => g.id)), out = [...keep];
  const add = (g: Gate) => { if (!have.has(g.id)) { have.add(g.id); out.push(g); } };
  const running = (prefix: string) => keep.some((g) => g.id.startsWith(prefix) && g.to >= c.today);
  weekly(c).forEach((g) => { if (g.metric.t !== 'muscle' || !keep.some((k) => k.metric.t === 'muscle' && k.from === g.from)) add(g); });
  if (!running('m-')) monthly(c).forEach(add);
  if (!running('r-')) { const g = red(c, keep.filter((k) => k.kind === 'red' && k.doneAt).length); if (g) add(g); }
  return out;
}
/** Marks newly cleared gates. */
export function clearGates(gates: readonly Gate[], c: GateContext): { gates: Gate[]; cleared: Gate[] } {
  const cleared: Gate[] = [];
  const next = gates.map((g) => {
    if (g.doneAt || c.today < g.from || c.today > g.to || gateProgress(g, c) < g.goal) return g;
    const d = { ...g, doneAt: c.today };
    cleared.push(d);
    return d;
  });
  return { gates: next, cleared };
}

/** Ten minutes, no equipment: five moves, two rounds, 45 s on and 15 s off. */
const PENALTY_POOL = ['Bodyweight_Squat', 'Pushups', 'Mountain_Climbers', 'v4-reverse-lunge', 'Plank', 'Butt_Lift_Bridge', 'Dead_Bug', 'Superman', 'v4-bird-dog', 'Russian_Twist'] as const;
export const PENALTY = { work: 45, rest: 15, rounds: 2, moves: 5, total: 600 } as const;
export function penaltyMoves(day: string): string[] {
  const k = Math.abs(Math.round(fromDay(day).getTime() / 86_400_000));
  return Array.from({ length: PENALTY.moves }, (_, i) => PENALTY_POOL[(k + i * 3) % PENALTY_POOL.length]!);
}
