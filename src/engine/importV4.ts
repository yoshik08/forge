import type { Session, SetLog } from './types';

/** FORGE v4 stored exercises by position. This maps each position to its v5 exercise. */
export const V4_MOVES: readonly string[] = [
  'Incline_Dumbbell_Press', 'Leverage_Chest_Press', 'Side_Lateral_Raise', 'Triceps_Pushdown_-_Rope_Attachment', 'Wide-Grip_Lat_Pulldown',
  'Seated_Cable_Rows', 'Reverse_Flyes', 'Hammer_Curls', 'Goblet_Squat', 'Romanian_Deadlift',
  'Lying_Leg_Curls', 'v4-bw-calf-raise', 'Cable_Crunch', 'Leg_Press', 'Seated_Dumbbell_Press',
  'Dumbbell_Bicep_Curl', 'Pushups', 'Split_Squat_with_Dumbbells', 'Butt_Lift_Bridge', 'Barbell_Squat',
  'Barbell_Bench_Press_-_Medium_Grip', 'V-Bar_Pulldown', 'Dumbbell_Incline_Row', 'Cable_Crossover', 'Cable_Rope_Overhead_Triceps_Extension',
  'Machine_Preacher_Curls', 'Standing_Low-Pulley_Deltoid_Raise', 'Barbell_Hip_Thrust', 'Seated_Leg_Curl', 'Seated_Calf_Raise',
  'Hanging_Leg_Raise', 'Dumbbell_Shrug', 'v4-side-plank-lift', 'Hyperextensions_Back_Extensions', 'v4-band-row',
  'Band_Pull_Apart', 'Dumbbell_Floor_Press', 'v4-assisted-pull-up', 'v4-reverse-lunge', 'Dead_Bug',
  'v4-bird-dog', 'v4-pike-push-up', 'v4-sliding-curl', 'v4-band-curl', 'Bench_Press_-_With_Bands',
  'One-Arm_Dumbbell_Row', 'Incline_Push-Up', 'Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench', 'v4-wall-slide', 'v4-snow-angel',
  'Push-Ups_-_Close_Triceps_Position', 'Bodyweight_Squat', 'v4-single-leg-calf-raise', 'Lateral_Raise_-_With_Bands', 'Low_Cable_Crossover',
  'Pullups', 'v4-db-rdl', 'Reverse_Crunch', 'v4-band-pulldown',
];

export interface V4Result { sessions: Session[]; skippedSets: number; kg?: number; raw: unknown }
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;

/** Accepts a v4 journal, or the { id, date, data } wrapper v4 kept in local storage. Returns null if it is neither. */
export function readV4(input: unknown, known: (id: string) => boolean): V4Result | null {
  const j = isObj(input) && isObj(input.data) && !isObj(input.days) ? input.data : input;
  if (!isObj(j) || !isObj(j.days) || !(j.version === 4 || (j.version === undefined && Array.isArray(j.week)))) return null;
  const sessions: Session[] = [];
  let skippedSets = 0, kg: number | undefined;
  for (const date of Object.keys(j.days).sort()) {
    const d = j.days[date];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isObj(d)) continue;
    if (num(d.kg, 30, 350)) kg = d.kg;
    const groups = new Map<string, SetLog[]>();
    const noon = new Date(`${date}T12:00:00`).getTime();
    (Array.isArray(d.sets) ? d.sets : []).forEach((s: unknown, n: number) => {
      if (!isObj(s) || s.kind === 'warm-up' || s.kind === 'drop') return;
      const ex = typeof s.i === 'number' ? V4_MOVES[s.i] : undefined;
      if (!ex || !known(ex) || !num(s.k, 0, 1000) || !num(s.r, 1, 200)) { skippedSets++; return; }
      const log: SetLog = { ex, kg: s.k, reps: Math.round(s.r), at: num(s.at, 1, 1e15) ? s.at : noon + n * 60_000 };
      groups.set(ex, [...(groups.get(ex) ?? []), log]);
    });
    if (!groups.size) continue;
    const at = [...groups.values()].flat().map((s) => s.at);
    sessions.push({
      id: `v4-${date}`, date, name: typeof d.plan === 'string' ? d.plan : 'FORGE v4 session', n: -1, kind: 'import',
      startedAt: Math.min(...at), finishedAt: Math.max(...at),
      items: [...groups].map(([ex, sets], i) => ({ key: `v4.${i}`, ex, count: sets.length, sets, target: { kg: 0, reps: [], why: '', fresh: false } })),
    });
  }
  if (kg === undefined && num(j.weight, 30, 350) && j.weight !== 55) kg = j.weight;
  return { sessions, skippedSets, kg, raw: j };
}
