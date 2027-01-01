import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { findEx, getEx } from '../engine/catalog';
import { today, weekday } from '../engine/dates';
import { readV4, type V4Result } from '../engine/importV4';
import { nextTarget, type Context } from '../engine/overload';
import { createPlan, withCurrentBlock } from '../engine/plan';
import { createQuest, setsDone, swapItem } from '../engine/session';
import type { BodyStats, Plan, Profile, Session } from '../engine/types';
import type { View3D } from '../lib/device';
import { idbStorage, onOtherTab } from './storage';

export interface Rest { until: number; total: number; label: string }
export interface Settings { sound: boolean; haptics: boolean; scanlines: boolean; view3d: View3D; build: 'male' | 'female' }

export interface Data {
  profile: Profile | null;
  plan: Plan | null;
  active: Session | null;
  history: Session[];
  rest: Rest | null;
  body: BodyStats;
  settings: Settings;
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
  setRest: (r: Rest | null) => void;
  nudgeRest: (seconds: number) => void;
  setDays: (days: number[]) => void;
  unban: (ex: string) => void;
  patchSettings: (s: Partial<Settings>) => void;
  importV4: (r: V4Result) => number;
  replaceAll: (d: Data) => void;
  reset: () => void;
}
export type Store = Data & Actions;

const blank = (): Data => ({
  profile: null, plan: null, active: null, history: [], rest: null, body: {},
  settings: { sound: false, haptics: true, scanlines: true, view3d: 'auto', build: 'male' }, v4: null, v4Note: null,
});

export const DATA_KEYS = Object.keys(blank()) as (keyof Data)[];
const STALE_MS = 5 * 3_600_000;
const seed = () => Math.random().toString(36).slice(2, 8);
const ctx = (s: Data): Context => ({ level: s.profile?.level ?? 'beginner', body: s.body, today: today() });
const byDate = (a: Session, b: Session) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0);

/** Moves a session into history and steps the plan queue forward. */
function close(s: Data, session: Session, at: number): Partial<Data> {
  if (!s.plan || !s.profile || setsDone(session) === 0) return { active: null, rest: null };
  return {
    active: null, rest: null,
    history: [...s.history, { ...session, finishedAt: at }].sort(byDate),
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
      return {
        ...blank(),
        onboard: (profile) => {
          const plan = createPlan(profile, today(), seed(), get().plan?.banned ?? []);
          set({ profile, plan, active: null, rest: null });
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
          const now = get();
          if (!force && todayState(now, day) !== 'quest') return;
          if (now.profile && now.plan) set({ active: createQuest(now.plan, now.profile, now.history, ctx(now)) });
        },
        logSet: (i, kg, reps) => {
          const s = get(), it = s.active?.items[i];
          if (!s.active || !it) return;
          const at = Date.now(), e = getEx(it.ex);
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
        finish: () => { const s = get(); if (s.active) set(close(s, s.active, Date.now())); },
        setRest: (rest) => set({ rest }),
        nudgeRest: (n) => set((s) => {
          if (!s.rest) return s;
          const until = s.rest.until + n * 1000;
          return until <= Date.now() ? { rest: null } : { rest: { ...s.rest, until, total: Math.max(s.rest.total, Math.ceil((until - Date.now()) / 1000)) } };
        }),
        setDays: (days) => { set((s) => (s.plan && days.length ? { plan: { ...s.plan, trainDays: [...days].sort() } } : s)); get().openToday(); },
        unban: (ex) => set((s) => (s.plan ? { plan: { ...s.plan, banned: s.plan.banned.filter((x) => x !== ex) } } : s)),
        patchSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
        importV4: (r) => {
          const s = get(), have = new Set(s.history.map((h) => h.id));
          const fresh = r.sessions.filter((x) => !have.has(x.id));
          const history = [...s.history, ...fresh].sort(byDate);
          const next: Partial<Data> = { history, v4: r.raw, body: { ...s.body, kg: s.body.kg ?? r.kg }, v4Note: null };
          // Nothing logged yet today: rebuild the targets from the imported numbers.
          if (s.active && setsDone(s.active) === 0) {
            const c = ctx({ ...s, ...next } as Data);
            next.active = { ...s.active, items: s.active.items.map((i) => ({ ...i, target: nextTarget(getEx(i.ex), i.count, history, c) })) };
          }
          set(next);
          return fresh.length;
        },
        replaceAll: (d) => { set({ ...blank(), ...d }); get().openToday(); },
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
        return { ...now, ...d, settings: { ...now.settings, ...d.settings } };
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
