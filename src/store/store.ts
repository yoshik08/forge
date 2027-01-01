import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { getEx } from '../engine/catalog';
import { addDays, today, weekday } from '../engine/dates';
import { nextTarget, type Context } from '../engine/overload';
import { addM, cheapestDay, macrosOf, planDay, ZERO, type DietType, type PlannedMeal, type Portion } from '../engine/diet';
import { dailyTargets, type Macros, type Targets } from '../engine/macros';
import type { Slot } from '../data/meals';
import { createPlan, withCurrentBlock } from '../engine/plan';
import { pastSets, sessionPrs, setPr, type Best, type Bests } from '../engine/records';
import { createQuest, setsDone, swapItem } from '../engine/session';
import type { BodyStats, Plan, Profile, Session } from '../engine/types';
import type { View3D } from '../lib/device';
import { idbStorage, onOtherTab } from './storage';

export interface Rest { until: number; total: number; /** Set when the set just logged was a record. */ pr?: string }
export interface Settings { sound: boolean; haptics: boolean; view3d: View3D; build: 'male' | 'female' }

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
  /** PRs typed in by hand, one per lift. */
  bests: Bests;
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
  saveBest: (b: Omit<Best, 'at'>) => void;
  removeBest: (ex: string) => void;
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
  replaceAll: (d: Data) => void;
  reset: () => void;
}
export type Store = Data & Actions;

const blank = (): Data => ({
  fuel: { type: null, budget: null, perWeek: false, prices: {}, days: {} },
  profile: null, plan: null, active: null, history: [], rest: null, body: {},
  settings: { sound: false, haptics: true, view3d: 'auto', build: 'male' },
  bests: {},
});

export const DATA_KEYS = Object.keys(blank()) as (keyof Data)[];
const STALE_MS = 5 * 3_600_000;
const seed = () => Math.random().toString(36).slice(2, 8);
const ctx = (s: Data): Context => ({ level: s.profile?.level ?? 'beginner', body: s.body, today: today(), bests: s.bests });
const byDate = (a: Session, b: Session) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0);

export const fullBody = (b: BodyStats): Required<BodyStats> | null => (b.kg && b.cm && b.age && b.sex ? { kg: b.kg, cm: b.cm, age: b.age, sex: b.sex } : null);
export function targetsOf(s: Pick<Data, 'body' | 'profile'>): Targets | null {
  const b = fullBody(s.body);
  return b && s.profile ? dailyTargets(b, s.profile.goal, s.profile.days) : null;
}
export const eatenOf = (d: FuelDay): Macros => addM(d.meals.filter((m) => d.eaten.includes(m.slot)).reduce((t, m) => addM(t, macrosOf(m.items)), ZERO), macrosOf(d.extra));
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

/** Moves a session into history and steps the plan forward. */
function close(s: Data, session: Session, at: number): Partial<Data> {
  if (!s.plan || !s.profile || setsDone(session) === 0) return { active: null, rest: null };
  return {
    active: null, rest: null,
    history: [...s.history, { ...session, finishedAt: at, prs: sessionPrs(session, s.history, s.bests) }].sort(byDate),
    plan: withCurrentBlock({ ...s.plan, done: s.plan.done + 1 }, s.profile),
  };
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
      /** Lifts not started yet today pick up a changed PR right away. */
      const retarget = () => set((s) => (s.active ? { active: { ...s.active, items: s.active.items.map((i) => (i.sets.length ? i : { ...i, target: nextTarget(getEx(i.ex), i.count, s.history, ctx(s)) })) } } : s));
      return {
        ...blank(),
        onboard: (profile) => {
          const plan = createPlan(profile, today(), seed(), get().plan?.banned ?? []);
          set({ profile, plan, active: null, rest: null });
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
            set(close(s, s.active, last));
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
          const pr = setPr({ ex: it.ex, kg, reps, at }, pastSets(s.history, s.bests, it.ex), todays);
          const items = s.active.items.map((x, n) => (n === i ? { ...x, sets: [...x.sets, { ex: x.ex, kg, reps, at }] } : x));
          const left = items.some((x) => x.sets.length < x.count);
          set({
            active: { ...s.active, startedAt: s.active.startedAt ?? at, items },
            rest: left ? { until: at + e.rest * 1000, total: e.rest, pr: pr?.text } : null,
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
        finish: () => { const s = get(); if (s.active) set(close(s, s.active, Date.now())); },
        saveBest: (b) => { set((s) => ({ bests: { ...s.bests, [b.ex]: { ...b, at: Date.now() } } })); retarget(); },
        removeBest: (ex) => { set((s) => ({ bests: Object.fromEntries(Object.entries(s.bests).filter(([k]) => k !== ex)) })); retarget(); },
        setRest: (rest) => set({ rest }),
        nudgeRest: (n) => set((s) => {
          if (!s.rest) return s;
          const until = s.rest.until + n * 1000;
          return until <= Date.now() ? { rest: null } : { rest: { ...s.rest, until, total: Math.max(s.rest.total, Math.ceil((until - Date.now()) / 1000)) } };
        }),
        setDays: (days) => { set((s) => (s.plan && days.length ? { plan: { ...s.plan, trainDays: [...days].sort() } } : s)); set((s) => ({ fuel: planFuel(s, true) })); get().openToday(); },
        setBody: (b) => { set((s) => ({ body: { ...s.body, ...b } })); set((s) => ({ fuel: planFuel(s, true) })); },
        setFuel: (f) => { set((s) => ({ fuel: { ...s.fuel, ...f } })); if ('type' in f || 'budget' in f) set((s) => ({ fuel: planFuel(s, true) })); },
        setPrice: (food, rs) => {
          set((s) => { const prices = { ...s.fuel.prices }; if (rs === null) delete prices[food]; else prices[food] = rs; return { fuel: { ...s.fuel, prices } }; });
          if (get().fuel.budget !== null) set((s) => ({ fuel: planFuel(s, true) }));
        },
        toggleEaten: (slot) => { patchDay((d) => ({ ...d, eaten: d.eaten.includes(slot) ? d.eaten.filter((x) => x !== slot) : [...d.eaten, slot] })); },
        swapMeal: (meal) => patchDay((d) => ({ ...d, meals: d.meals.map((m) => (m.slot === meal.slot ? meal : m)) })),
        addWater: (ml) => patchDay((d) => ({ ...d, water: Math.max(0, d.water + ml) })),
        addFood: (p) => { patchDay((d) => ({ ...d, extra: [...d.extra, p] })); },
        removeFood: (i) => patchDay((d) => ({ ...d, extra: d.extra.filter((_, n) => n !== i) })),
        unban: (ex) => set((s) => (s.plan ? { plan: { ...s.plan, banned: s.plan.banned.filter((x) => x !== ex) } } : s)),
        patchSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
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
