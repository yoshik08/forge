import { getEx } from './catalog';
import { addDays, weekday } from './dates';
import { effectiveKg } from './overload';
import { DEFAULT_BODY_KG, rankFor, type MuscleScore } from './ranks';
import { MUSCLES, type BodyStats, type Muscle, type Plan, type Session, type SetLog } from './types';
import { creditsBetween } from './volume';

/** XP rules. docs/PROGRESSION.md lists them as a table. */
export const XP = {
  set: 10, per100kg: 1, tonnageCap: 150, quest: 100, penalty: 40,
  streakStep: 0.02, streakCap: 0.3,
  pr: { weight: 1.5, rep: 1.25, volume: 1.25 },
} as const;
/** Hunter Level needed for each of the eight ranks. */
export const HUNTER_RANK_AT = [1, 10, 20, 35, 50, 70, 100, 130] as const;

/** XP to go from level n to n + 1. */
export const xpToNext = (level: number): number => 150 + 50 * level;
export function levelFor(xp: number): { level: number; into: number; need: number; rank: number } {
  let level = 1, left = Math.max(0, Math.floor(xp));
  while (left >= xpToNext(level)) left -= xpToNext(level++);
  return { level, into: left, need: xpToNext(level), rank: rankFor(level, HUNTER_RANK_AT) };
}

export type PrKind = 'weight' | 'rep' | 'volume';
export interface Pr { ex: string; kind: PrKind; text: string }

const setsOf = (s: Session, ex: string) => s.items.flatMap((i) => i.sets).filter((x) => x.ex === ex);
export const pastSets = (history: readonly Session[], ex: string): SetLog[] => history.flatMap((s) => setsOf(s, ex));
const num = (n: number) => String(Math.round(n * 10) / 10);

/** Is this set a record? Needs at least one earlier session with the lift, so first times never count. */
export function setPr(set: SetLog, before: readonly SetLog[], today: readonly SetLog[] = []): Pr | null {
  if (!before.length) return null;
  const e = getEx(set.ex), all = [...before, ...today], unit = e.sec ? 's' : ' reps';
  if (e.assist) {
    const least = Math.min(...all.map((s) => s.kg));
    return set.kg < least ? { ex: set.ex, kind: 'weight', text: `${num(set.kg)} kg of help, down from ${num(least)}` } : null;
  }
  const best = Math.max(...all.map((s) => s.kg));
  if (set.kg > best) return { ex: set.ex, kind: 'weight', text: `${num(set.kg)} kg, up from ${num(best)}` };
  const rivals = all.filter((s) => s.kg >= set.kg);
  const reps = Math.max(0, ...rivals.map((s) => s.reps));
  return set.reps > reps ? { ex: set.ex, kind: 'rep', text: `${set.reps}${unit}${set.kg ? ` at ${num(set.kg)} kg` : ''}, up from ${reps}` } : null;
}

/** Work done on one lift in one session. Body-weight lifts count the share of body weight they move. */
export const liftVolume = (sets: readonly SetLog[], body: number): number =>
  sets.reduce((n, s) => { const e = getEx(s.ex); return n + (e.assist ? 0 : e.sec ? s.reps : (effectiveKg(e, s.kg, body) || 1) * s.reps); }, 0);

export function sessionPrs(s: Session, before: readonly Session[], body: number): Pr[] {
  const out: Pr[] = [];
  for (const ex of new Set(s.items.flatMap((i) => i.sets.map((x) => x.ex)))) {
    const mine = setsOf(s, ex), past = before.map((h) => setsOf(h, ex)).filter((x) => x.length);
    if (!past.length) continue;
    const found = mine.map((x, i) => setPr(x, past.flat(), mine.slice(0, i))).filter((p): p is Pr => !!p);
    const top = found.filter((p) => p.kind === 'weight').at(-1) ?? found.at(-1);
    if (top) { out.push(top); continue; }
    const best = Math.max(...past.map((x) => liftVolume(x, body))), now = liftVolume(mine, body);
    if (!getEx(ex).assist && best > 0 && now > best * 1.005) out.push({ ex, kind: 'volume', text: `Most work in one session, up ${Math.max(1, Math.round((now / best - 1) * 100))}%` });
  }
  return out;
}

export interface XpReport { sets: number; tonnage: number; quest: number; pr: number; streak: number; total: number }
export function sessionXp(s: Session, prs: readonly Pr[], streak: number, body = DEFAULT_BODY_KG): XpReport {
  if (s.kind === 'penalty') return { sets: 0, tonnage: 0, quest: XP.penalty, pr: 0, streak: 0, total: XP.penalty };
  let sets = 0, tons = 0, pr = 0, room: number = XP.tonnageCap;
  for (const ex of new Set(s.items.flatMap((i) => i.sets.map((x) => x.ex)))) {
    const mine = setsOf(s, ex), e = getEx(ex);
    const a = mine.length * XP.set;
    const b = e.sec ? 0 : Math.min(room, (liftVolume(mine, body) / 100) * XP.per100kg);
    room -= b;
    sets += a;
    tons += b;
    const hit = prs.find((p) => p.ex === ex);
    if (hit) pr += (a + b) * (XP.pr[hit.kind] - 1);
  }
  const done = s.items.every((i) => i.sets.length >= i.count);
  const quest = s.kind === 'quest' ? Math.round(XP.quest * (done ? 1 : 0.5)) : 0;
  const base = sets + tons + pr + quest;
  const bonus = s.kind === 'quest' ? base * Math.min(XP.streakCap, streak * XP.streakStep) : 0;
  const r = { sets, tonnage: Math.round(tons), quest, pr: Math.round(pr), streak: Math.round(bonus), total: 0 };
  return { ...r, total: r.sets + r.tonnage + r.quest + r.pr + r.streak };
}

// --- Streak -------------------------------------------------------------------------------------

export interface Streak {
  count: number;
  best: number;
  /** Last scheduled day that has been settled. */
  settled: string;
  /** An extra session waiting to cover the next scheduled day. */
  bank: number;
  /** A missed day that a Penalty Quest can still repair. */
  pending: string | null;
}
export const newStreak = (today: string): Streak => ({ count: 0, best: 0, settled: addDays(today, -1), bank: 0, pending: null });
const nextScheduled = (day: string, days: readonly number[]): string => {
  for (let i = 1; i <= 7; i++) { const d = addDays(day, i); if (days.includes(weekday(d))) return d; }
  return addDays(day, 7);
};

/**
 * Settles every scheduled day whose window has closed. A quest counts for its scheduled day if it is
 * finished any time before the next scheduled day, and one spare session covers the next day.
 * The first miss is held as `pending` so a Penalty Quest can save it; a second miss ends the streak.
 */
export function settleStreak(s: Streak, plan: Plan, history: readonly Session[], today: string): Streak {
  let out = s;
  const days = plan.trainDays;
  for (let d = nextScheduled(s.settled, days), guard = 0; guard < 400; guard++) {
    const end = nextScheduled(d, days);
    if (end > today) break;
    const done = history.filter((h) => h.kind === 'quest' && h.date >= d && h.date < end).length;
    if (done > 0) out = { ...out, settled: d, bank: Math.min(1, out.bank + done - 1) };
    else if (out.bank > 0) out = { ...out, settled: d, bank: out.bank - 1 };
    else if (out.count > 0 && !out.pending) out = { ...out, settled: d, pending: d };
    else out = { ...out, settled: d, count: 0, pending: null };
    d = end;
  }
  return out;
}
/** Called when a quest is finished. Training past an unrepaired miss starts a new streak. */
export function extendStreak(s: Streak, firstToday: boolean): Streak {
  const count = s.pending ? 1 : s.count + (firstToday ? 1 : 0);
  return { ...s, count, pending: null, best: Math.max(s.best, count) };
}
export const repairStreak = (s: Streak): Streak => ({ ...s, pending: null });

// --- Five stats ---------------------------------------------------------------------------------

export interface Stats { STR: number; END: number; AGI: number; VIT: number; DISC: number }
export const STAT_INFO: Record<keyof Stats, string> = {
  STR: 'Estimated 1RM on your main movers', END: 'Weekly training volume', AGI: 'Core work and weekly consistency',
  VIT: 'Recovery between sessions and nutrition targets', DISC: 'Streak and quests completed',
};
const MOVERS: Muscle[] = ['chest', 'midBack', 'frontDelts', 'quads', 'hamstrings', 'glutes'];
const avg = (n: readonly number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0);

/** Share of trained muscles that had 48 hours since their last hard session, over 14 days. */
export function recoveryShare(history: readonly Session[], today: string): number {
  const log = history.filter((h) => h.date > addDays(today, -17)).map((h) => ({ date: h.date, at: h.finishedAt ?? 0, c: creditsBetween([h], h.date, h.date) }));
  let ok = 0, all = 0;
  log.forEach((s, i) => {
    if (s.date <= addDays(today, -14)) return;
    for (const m of MUSCLES) {
      if (s.c[m] < 3) continue;
      const last = log.slice(0, i).reverse().find((x) => x.c[m] >= 3);
      all++;
      if (!last || s.at - last.at >= 46 * 3_600_000) ok++;
    }
  });
  return all ? ok / all : 0;
}
/** Quests finished against quests scheduled in the last 28 days, or since the plan began. */
export function completion(plan: Plan, history: readonly Session[], today: string): number {
  const from = plan.start > addDays(today, -27) ? plan.start : addDays(today, -27);
  let due = 0;
  for (let d = from; d <= today; d = addDays(d, 1)) if (plan.trainDays.includes(weekday(d)) && (d < today || history.some((h) => h.kind === 'quest' && h.date === d))) due++;
  const done = history.filter((h) => h.kind === 'quest' && h.date >= from && h.date <= today).length;
  return due ? Math.min(1, done / due) : 0;
}
export function hunterStats(o: { scores: Record<Muscle, MuscleScore>; history: readonly Session[]; plan: Plan; streak: Streak; today: string; nutrition: number; body: BodyStats }): Stats {
  const weeks = Array.from({ length: 8 }, (_, w) => o.history.some((h) => h.kind !== 'penalty' && h.date > addDays(o.today, -7 * (w + 1)) && h.date <= addDays(o.today, -7 * w)));
  const pct = (n: number) => Math.round(100 * Math.max(0, Math.min(1, n)));
  return {
    STR: pct(avg(MOVERS.map((m) => o.scores[m].strength))),
    END: pct(avg(MUSCLES.map((m) => o.scores[m].volume))),
    AGI: pct(0.5 * o.scores.core.volume + 0.5 * (weeks.filter(Boolean).length / 8)),
    VIT: pct(0.5 * recoveryShare(o.history, o.today) + 0.5 * o.nutrition),
    DISC: pct(0.5 * Math.min(1, o.streak.count / 12) + 0.5 * completion(o.plan, o.history, o.today)),
  };
}
