import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { findEx, getEx } from '../engine/catalog';
import { today, weekday } from '../engine/dates';
import { readV4, type V4Result } from '../engine/importV4';
import { nextTarget, type Context } from '../engine/overload';
import { addDays } from '../engine/dates';
import { addM, cheapestDay, macrosOf, planDay, ZERO, type DietType, type PlannedMeal, type Portion } from '../engine/diet';
import { dailyTargets, type Macros, type Targets } from '../engine/macros';
import type { Slot } from '../data/meals';
import { createPlan, withCurrentBlock } from '../engine/plan';
import { AURAS, clearGates, refreshGates, type AuraId, type Gate, type GateContext } from '../engine/gates';
import { extendStreak, levelFor, newStreak, pastSets, repairStreak, sessionPrs, sessionXp, setPr, settleStreak, type Streak } from '../engine/progress';
import { DEFAULT_BODY_KG, muscleScores, rankName } from '../engine/ranks';
import { createQuest, setsDone, swapItem } from '../engine/session';
import { useNotices, type NoticeLine } from './notices';
import { MUSCLES, MUSCLE_NAME, type BodyStats, type Plan, type Profile, type Session } from '../engine/types';
import type { View3D } from '../lib/device';
import { idbStorage, onOtherTab } from './storage';

export interface Rest { until: number; total: number; label: string }
export interface Settings { sound: boolean; haptics: boolean; scanlines: boolean; view3d: View3D; build: 'male' | 'female' }

export interface FuelDay { target: Macros; training: boolean; meals: PlannedMeal[]; eaten: Slot[]; extra: Portion[]; water: number }
export interface Fuel { type: DietType | null; /** Rupees a day, or null for no limit. */ budget: number | null; perWeek: boolean; prices: Record<string, number>; days: Record<string, FuelDay> }

export interface Data {
  fuel: Fuel;
  profile: Profile | null;
  plan: Plan | null;
  active: Session | null;
  history: Session[];
  rest: Rest | null;
  body: BodyStats;
  settings: Settings;
  streak: Streak | null;
  gates: Gate[];
  auras: AuraId[];
  aura: AuraId;
  titles: string[];
  title: string | null;
  /** When the running Penalty Quest began. */
  penaltyAt: number | null;
  /** The untouched v4 journal, kept so nothing from the old app is lost. */
  v4: unknown;
  v4Note: string | null;
}

export interface Actions {
  onboard: (p: Profile) => void;
  /** Opens, refreshes or closes today's quest. `force` pulls the next one forward on a rest day. */
  openToday: (force?: boolean) => void;
  logSet: (item: number, kg: number, reps: number) => void;
  editSet: (item: number, set: number, kg: number, reps: number) => void;
  removeSet: (item: number, set: number) => void;
  addSet: (item: number) => void;
  swap: (item: number, ex: string, forever: boolean) => void;
  finish: () => void;
  startPenalty: () => void;
  endPenalty: (done: boolean) => void;
  skipPenalty: () => void;
  wear: (w: { aura?: AuraId; title?: string | null }) => void;
  setRest: (r: Rest | null) => void;
  nudgeRest: (seconds: number) => void;
  setDays: (days: number[]) => void;
  setBody: (b: BodyStats) => void;
  setFuel: (f: Partial<Pick<Fuel, 'type' | 'budget' | 'perWeek'>>) => void;
  setPrice: (food: string, rs: number | null) => void;
  toggleEaten: (slot: Slot) => void;
  swapMeal: (meal: PlannedMeal) => void;
  addWater: (ml: number) => void;
  addFood: (p: Portion) => void;
  removeFood: (i: number) => void;
  unban: (ex: string) => void;
  patchSettings: (s: Partial<Settings>) => void;
  importV4: (r: V4Result) => number;
  replaceAll: (d: Data) => void;
  reset: () => void;
}
export type Store = Data & Actions;

const blank = (): Data => ({
  fuel: { type: null, budget: null, perWeek: false, prices: {}, days: {} },
  profile: null, plan: null, active: null, history: [], rest: null, body: {},
  settings: { sound: false, haptics: true, scanlines: true, view3d: 'auto', build: 'male' },
  streak: null, gates: [], auras: ['ember'], aura: 'ember', titles: [], title: null, penaltyAt: null, v4: null, v4Note: null,
});

export const DATA_KEYS = Object.keys(blank()) as (keyof Data)[];
const STALE_MS = 5 * 3_600_000;
const seed = () => Math.random().toString(36).slice(2, 8);
const ctx = (s: Data): Context => ({ level: s.profile?.level ?? 'beginner', body: s.body, today: today() });
const byDate = (a: Session, b: Session) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0);

export const fullBody = (b: BodyStats): Required<BodyStats> | null => (b.kg && b.cm && b.age && b.sex ? { kg: b.kg, cm: b.cm, age: b.age, sex: b.sex } : null);
export function targetsOf(s: Pick<Data, 'body' | 'profile'>): Targets | null {
  const b = fullBody(s.body);
  return b && s.profile ? dailyTargets(b, s.profile.goal, s.profile.days) : null;
}
export const eatenOf = (d: FuelDay): Macros => addM(d.meals.filter((m) => d.eaten.includes(m.slot)).reduce((t, m) => addM(t, macrosOf(m.items)), ZERO), macrosOf(d.extra));
/** Days on target: calories within 10% and at least 90% of the protein. */
const onTarget = (d: FuelDay): boolean => { const e = eatenOf(d); return Math.abs(e.k / d.target.k - 1) <= 0.1 && e.p >= d.target.p * 0.9; };
export const nutritionShare = (s: Data, day = today()): number => Array.from({ length: 7 }, (_, i) => s.fuel.days[addDays(day, -i)]).filter((d) => d && onTarget(d)).length / 7;
const proteinDays = (s: Data): string[] => Object.entries(s.fuel.days).filter(([, d]) => eatenOf(d).p >= d.target.p * 0.9).map(([k]) => k);

/** Plans meals for today and the next six days. Eaten meals are never touched; `fresh` rebuilds the rest. */
function planFuel(s: Data, fresh: boolean): Fuel {
  const t = targetsOf(s), f = s.fuel;
  if (!t || !f.type || !s.plan) return f;
  const days = { ...f.days }, now = today();
  // If the budget cannot reach the targets, plan the cheapest day that does and let the page say so.
  const floor = new Map<boolean, ReturnType<typeof cheapestDay>>();
  const lowest = (training: boolean, target: Macros) => { let r = floor.get(training); if (!r) floor.set(training, r = cheapestDay({ target, diet: f.type!, prices: f.prices })); return r; };
  for (let i = 0; i < 7; i++) {
    const day = addDays(now, i), old = days[day];
    if (old && !fresh && old.meals.length) continue;
    const training = s.plan.trainDays.includes(weekday(day)), target = training ? t.train : t.rest;
    const locked = old ? old.meals.filter((m) => old.eaten.includes(m.slot)) : [];
    const recent = [1, 2, 3].map((n) => days[addDays(day, -n)]?.meals.map((m) => m.meal) ?? []);
    const low = f.budget !== null && !locked.length ? lowest(training, target) : null;
    const r = low && f.budget !== null && f.budget < low.cost ? low : planDay({ target, diet: f.type, prices: f.prices, seed: `${s.plan.seed}|${day}`, budget: f.budget, recent, locked });
    days[day] = { target, training, meals: r.meals, eaten: old?.eaten ?? [], extra: old?.extra ?? [], water: old?.water ?? 0 };
  }
  return { ...f, days };
}

const kgOf = (s: Data) => s.body.kg ?? DEFAULT_BODY_KG;
export const totalXp = (s: Pick<Data, 'history' | 'gates'>): number =>
  s.history.reduce((n, h) => n + (h.xp?.total ?? 0), 0) + s.gates.reduce((n, g) => n + (g.doneAt ? g.xp : 0), 0);

export function gateContext(s: Data, day = today()): GateContext | null {
  if (!s.plan || !s.profile) return null;
  return { today: day, history: s.history, plan: s.plan, profile: s.profile, body: s.body, scores: muscleScores(s.history, day, s.body), proteinDays: proteinDays(s), hasDiet: !!s.fuel.type && !!targetsOf(s) };
}
/** Opens, clears and rewards gates for the given state. */
function gateStep(s: Data): { patch: Partial<Data>; cleared: Gate[] } {
  const c = gateContext(s);
  if (!c) return { patch: {}, cleared: [] };
  const { gates, cleared } = clearGates(refreshGates(s.gates, c), c);
  return {
    cleared,
    patch: {
      gates,
      auras: [...new Set([...s.auras, ...cleared.flatMap((g) => (g.award?.aura ? [g.award.aura] : []))])],
      titles: [...new Set([...s.titles, ...cleared.flatMap((g) => (g.award?.title ? [g.award.title] : []))])],
    },
  };
}

/** Everything that changed between two states, as one System Notification. */
function announce(before: Data, after: Data, cleared: readonly Gate[], session?: Session): void {
  const a = levelFor(totalXp(before)), b = levelFor(totalXp(after)), day = today();
  const was = muscleScores(before.history, day, before.body), now = muscleScores(after.history, day, after.body);
  const lines: NoticeLine[] = [];
  const ups = MUSCLES.filter((m) => now[m].rank > was[m].rank).sort((x, y) => now[y].rank - now[x].rank);
  for (const m of ups.slice(0, 4)) lines.push({ text: MUSCLE_NAME[m], value: rankName(now[m].rank) });
  if (ups.length > 4) lines.push({ text: `and ${ups.length - 4} more muscles ranked up` });
  for (const p of session?.prs?.slice(0, 3) ?? []) lines.push({ text: `PR: ${getEx(p.ex).name}`, value: p.text, tone: 'crimson' });
  for (const g of cleared) lines.push({ text: `${g.title} cleared`, value: g.award?.aura && !before.auras.includes(g.award.aura) ? `${AURAS[g.award.aura].name} aura unlocked` : `+${g.xp} XP` });
  const rankUp = b.rank > a.rank, levelUp = b.level > a.level, redGate = cleared.some((g) => g.kind === 'red');
  if (!rankUp && !levelUp && !ups.length && !cleared.length && !session?.prs?.length) return;
  useNotices.getState().show({
    title: rankUp ? 'RANK UP' : levelUp ? 'LEVEL UP' : cleared.length ? 'GATE CLEARED' : ups.length ? 'MUSCLE RANK UP' : 'NEW RECORD',
    tone: b.rank >= 5 && (rankUp || levelUp) ? 'violet' : redGate || (!levelUp && !ups.length && !cleared.length) ? 'crimson' : 'cyan',
    big: rankUp ? rankName(b.rank) : levelUp ? `Level ${b.level}` : cleared.length ? cleared[0]!.title : ups.length ? rankName(now[ups[0]!].rank) : 'Personal best',
    sub: rankUp ? `Level ${b.level}` : levelUp ? `From level ${a.level}` : undefined,
    lines,
  });
}

/** Moves a session into history, pays out XP, and steps the plan, streak and gates forward. */
function close(s: Data, session: Session, at: number): { next: Data; cleared: Gate[]; session?: Session } {
  if (!s.plan || !s.profile || setsDone(session) === 0) return { next: { ...s, active: null, rest: null }, cleared: [] };
  const firstToday = !s.history.some((h) => h.kind === 'quest' && h.date === session.date);
  const streak = extendStreak(settleStreak(s.streak ?? newStreak(s.plan.start), s.plan, s.history, session.date), firstToday);
  const prs = sessionPrs(session, s.history, kgOf(s));
  const closed: Session = { ...session, finishedAt: at, prs, xp: sessionXp(session, prs, streak.count - 1, kgOf(s)) };
  const moved: Data = {
    ...s, active: null, rest: null, streak, history: [...s.history, closed].sort(byDate),
    plan: withCurrentBlock({ ...s.plan, done: s.plan.done + 1 }, s.profile),
  };
  const g = gateStep(moved);
  return { next: { ...moved, ...g.patch }, cleared: g.cleared, session: closed };
}

export type TodayState = 'quest' | 'cleared' | 'rest';
export function todayState(s: Data, day = today()): TodayState {
  if (s.active) return 'quest';
  if (s.history.some((h) => h.kind === 'quest' && h.date === day)) return 'cleared';
  return s.plan?.trainDays.includes(weekday(day)) ? 'quest' : 'rest';
}

export const useForge = create<Store>()(
  persist(
    (set, get) => {
      const patchItem = (i: number, fn: (it: Session['items'][number]) => Session['items'][number]) =>
        set((s) => (s.active ? { active: { ...s.active, items: s.active.items.map((x, n) => (n === i ? fn(x) : x)) } } : s));
      const patchDay = (fn: (d: FuelDay) => FuelDay) => set((s) => { const k = today(), d = s.fuel.days[k]; return d ? { fuel: { ...s.fuel, days: { ...s.fuel.days, [k]: fn(d) } } } : s; });
      /** Eating can clear a gate too. */
      const gates = () => { const s = get(), g = gateStep(s), next = { ...s, ...g.patch }; set(g.patch); if (g.cleared.length) announce(s, next, g.cleared); };
      return {
        ...blank(),
        onboard: (profile) => {
          const plan = createPlan(profile, today(), seed(), get().plan?.banned ?? []);
          const old = get().streak;
          set({ profile, plan, active: null, rest: null, streak: { ...newStreak(today()), count: old?.count ?? 0, best: old?.best ?? 0 } });
          set((s) => ({ fuel: planFuel(s, true) }));
          get().openToday();
        },
        openToday: (force = false) => {
          const s = get();
          if (!s.profile || !s.plan) return;
          const day = today();
          if (s.active) {
            if (s.active.date === day) return;
            const last = Math.max(0, ...s.active.items.flatMap((i) => i.sets.map((x) => x.at)));
            if (last && Date.now() - last < STALE_MS) return; // still training past midnight
            set(close(s, s.active, last).next);
          }
          {
            const c = get();
            if (c.plan) {
              // Sessions logged before XP existed, or imported, are paid out once here.
              const history = c.history.some((h) => !h.xp) ? c.history.map((h) => (h.xp ? h : { ...h, xp: sessionXp(h, [], 0, kgOf(c)) })) : c.history;
              const streak = settleStreak(c.streak ?? newStreak(c.plan.start), c.plan, history, day);
              const g = gateStep({ ...c, history, streak });
              if (history !== c.history || streak !== c.streak || g.cleared.length || JSON.stringify(g.patch.gates) !== JSON.stringify(c.gates)) set({ history, streak, ...g.patch });
            }
          }
          if (get().fuel.type) { const fuel = planFuel(get(), false); if (Object.keys(fuel.days).length !== Object.keys(get().fuel.days).length) set({ fuel }); }
          const now = get();
          if (!force && todayState(now, day) !== 'quest') return;
          if (now.profile && now.plan) set({ active: createQuest(now.plan, now.profile, now.history, ctx(now)) });
        },
        logSet: (i, kg, reps) => {
          const s = get(), it = s.active?.items[i];
          if (!s.active || !it) return;
          const at = Date.now(), e = getEx(it.ex), todays = s.active.items.flatMap((x) => x.sets).filter((x) => x.ex === it.ex);
          const past = pastSets(s.history, it.ex), pr = setPr({ ex: it.ex, kg, reps, at }, past, todays);
          // One banner per lift per session, so a good day does not turn into a wall of pop-ups.
          if (pr && !todays.some((x, n) => setPr(x, past, todays.slice(0, n)))) useNotices.getState().flash(pr);
          const items = s.active.items.map((x, n) => (n === i ? { ...x, sets: [...x.sets, { ex: x.ex, kg, reps, at }] } : x));
          const left = items.some((x) => x.sets.length < x.count);
          set({
            active: { ...s.active, startedAt: s.active.startedAt ?? at, items },
            rest: left ? { until: at + e.rest * 1000, total: e.rest, label: e.name } : null,
          });
        },
        editSet: (i, n, kg, reps) => patchItem(i, (it) => ({ ...it, sets: it.sets.map((x, k) => (k === n ? { ...x, kg, reps } : x)) })),
        removeSet: (i, n) => patchItem(i, (it) => ({ ...it, sets: it.sets.filter((_, k) => k !== n) })),
        addSet: (i) => patchItem(i, (it) => ({ ...it, count: it.count + 1 })),
        swap: (i, ex, forever) => {
          const s = get(), it = s.active?.items[i];
          if (!s.active || !it || !s.plan) return;
          patchItem(i, (x) => swapItem(x, ex, s.history, ctx(s)));
          if (!forever) return;
          const old = it.ex;
          set((now) => now.plan ? {
            plan: {
              ...now.plan,
              banned: [...new Set([...now.plan.banned.filter((b) => b !== ex), old])],
              blocks: now.plan.blocks.map((b, k, all) => (k < all.length - 1 ? b : {
                ...b, sessions: b.sessions.map((q) => ({ ...q, slots: q.slots.map((x) => (x.ex === old ? { ...x, ex } : x)) })),
              })),
            },
          } : now);
        },
        finish: () => {
          const s = get();
          if (!s.active) return;
          const { next, cleared, session } = close(s, s.active, Date.now());
          set(next);
          announce(s, next, cleared, session);
        },
        startPenalty: () => set({ penaltyAt: Date.now() }),
        endPenalty: (done) => {
          const s = get();
          if (!done || !s.streak) { set({ penaltyAt: null }); return; }
          const at = Date.now(), p: Session = { id: `penalty-${at}`, date: today(), name: 'Penalty Quest', n: -1, kind: 'penalty', items: [], startedAt: s.penaltyAt ?? at, finishedAt: at, prs: [] };
          const next: Data = { ...s, penaltyAt: null, streak: repairStreak(s.streak), history: [...s.history, { ...p, xp: sessionXp(p, [], 0) }].sort(byDate) };
          set(next);
          announce(s, next, []);
        },
        skipPenalty: () => set((s) => (s.streak ? { penaltyAt: null, streak: { ...s.streak, pending: null, count: 0 } } : s)),
        wear: (w) => set((s) => ({ aura: w.aura && s.auras.includes(w.aura) ? w.aura : s.aura, title: w.title === undefined ? s.title : w.title })),
        setRest: (rest) => set({ rest }),
        nudgeRest: (n) => set((s) => {
          if (!s.rest) return s;
          const until = s.rest.until + n * 1000;
          return until <= Date.now() ? { rest: null } : { rest: { ...s.rest, until, total: Math.max(s.rest.total, Math.ceil((until - Date.now()) / 1000)) } };
        }),
        setDays: (days) => { set((s) => (s.plan && days.length ? { plan: { ...s.plan, trainDays: [...days].sort() } } : s)); set((s) => ({ fuel: planFuel(s, true) })); get().openToday(); },
        setBody: (b) => { set((s) => ({ body: { ...s.body, ...b } })); set((s) => ({ fuel: planFuel(s, true) })); },
        setFuel: (f) => { set((s) => ({ fuel: { ...s.fuel, ...f } })); if ('type' in f || 'budget' in f) set((s) => ({ fuel: planFuel(s, true) })); gates(); },
        setPrice: (food, rs) => {
          set((s) => { const prices = { ...s.fuel.prices }; if (rs === null) delete prices[food]; else prices[food] = rs; return { fuel: { ...s.fuel, prices } }; });
          if (get().fuel.budget !== null) set((s) => ({ fuel: planFuel(s, true) }));
        },
        toggleEaten: (slot) => { patchDay((d) => ({ ...d, eaten: d.eaten.includes(slot) ? d.eaten.filter((x) => x !== slot) : [...d.eaten, slot] })); gates(); },
        swapMeal: (meal) => patchDay((d) => ({ ...d, meals: d.meals.map((m) => (m.slot === meal.slot ? meal : m)) })),
        addWater: (ml) => patchDay((d) => ({ ...d, water: Math.max(0, d.water + ml) })),
        addFood: (p) => { patchDay((d) => ({ ...d, extra: [...d.extra, p] })); gates(); },
        removeFood: (i) => patchDay((d) => ({ ...d, extra: d.extra.filter((_, n) => n !== i) })),
        unban: (ex) => set((s) => (s.plan ? { plan: { ...s.plan, banned: s.plan.banned.filter((x) => x !== ex) } } : s)),
        patchSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
        importV4: (r) => {
          const s = get(), have = new Set(s.history.map((h) => h.id));
          const fresh = r.sessions.filter((x) => !have.has(x.id)).map((x) => ({ ...x, prs: [], xp: sessionXp(x, [], 0, s.body.kg ?? r.kg) }));
          const history = [...s.history, ...fresh].sort(byDate);
          const next: Partial<Data> = { history, v4: r.raw, body: { ...s.body, kg: s.body.kg ?? r.kg }, v4Note: null };
          // Nothing logged yet today: rebuild the targets from the imported numbers.
          if (s.active && setsDone(s.active) === 0) {
            const c = ctx({ ...s, ...next } as Data);
            next.active = { ...s.active, items: s.active.items.map((i) => ({ ...i, target: nextTarget(getEx(i.ex), i.count, history, c) })) };
          }
          set(next);
          // Open gates were chosen without this history, so pick them again.
          const now = get();
          set(gateStep({ ...now, gates: now.gates.filter((g) => g.doneAt) }).patch);
          return fresh.length;
        },
        replaceAll: (d) => { const b = blank(); set({ ...b, ...d, settings: { ...b.settings, ...d.settings }, fuel: { ...b.fuel, ...d.fuel } }); get().openToday(); },
        reset: () => set(blank()),
      };
    },
    {
      name: 'forge-v5',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => Object.fromEntries(DATA_KEYS.map((k) => [k, s[k]])) as unknown as Store,
      merge: (saved, now) => {
        const d = (saved ?? {}) as Partial<Data>;
        return { ...now, ...d, settings: { ...now.settings, ...d.settings }, fuel: { ...now.fuel, ...d.fuel } };
      },
    },
  ),
);

onOtherTab(() => { void useForge.persist.rehydrate(); });

/** v4 kept its journal in local storage on the same address. Read it once; the original is never changed. */
export function findLocalV4(): V4Result | null {
  for (const key of ['forge-pwa-current-v4', 'forge-v1']) {
    try {
      const text = localStorage.getItem(key);
      const r = text ? readV4(JSON.parse(text), (id) => !!findEx(id)) : null;
      if (r?.sessions.length) return r;
    } catch { /* unreadable: ignore, the original stays where it is */ }
  }
  return null;
}
