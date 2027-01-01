import type { Pr } from './records';

export const MUSCLES = [
  'chest', 'upperBack', 'midBack', 'lowerBack', 'frontDelts', 'sideDelts', 'rearDelts',
  'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'calves', 'core',
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const MUSCLE_NAME: Record<Muscle, string> = {
  chest: 'Chest', upperBack: 'Upper Back', midBack: 'Mid Back', lowerBack: 'Lower Back',
  frontDelts: 'Front Delts', sideDelts: 'Side Delts', rearDelts: 'Rear Delts',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', quads: 'Quads',
  hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', core: 'Core',
};

export type Pattern = 'hPush' | 'vPush' | 'hPull' | 'vPull' | 'hinge' | 'squat' | 'lunge' | 'carry' | 'core' | 'isolation';
export const PATTERN_NAME: Record<Pattern, string> = {
  hPush: 'Horizontal push', vPush: 'Vertical push', hPull: 'Horizontal pull', vPull: 'Vertical pull',
  hinge: 'Hinge', squat: 'Squat', lunge: 'Lunge', carry: 'Carry', core: 'Core', isolation: 'Isolation',
};
export type Equip = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'bodyweight' | 'kettlebell' | 'band' | 'other';

export interface Exercise {
  id: string;
  name: string;
  primary: Muscle;
  /** Set credit per muscle: 1 for a main muscle, 0.5 for an assisting one. */
  credit: Partial<Record<Muscle, number>>;
  pattern: Pattern;
  equip: Equip;
  compound: boolean;
  lo: number;
  hi: number;
  rest: number;
  tempo: string;
  tier: number;
  /** e1RM / body weight that earns full strength marks. 0 = not strength-scored. */
  ref: number;
  cues: string[];
  level: number;
  /** Share of body weight moved, for body-weight lifts. */
  bw?: number;
  start?: number;
  uni?: boolean;
  /** Reps are seconds. */
  sec?: boolean;
  /** Logged weight is assistance: less is harder. */
  assist?: boolean;
  /** Needs a pull-up bar, dip bars or a strap anchor. */
  bar?: boolean;
}

export type Goal = 'cut' | 'bulk' | 'recomp';
export type Days = 3 | 4 | 5 | 6;
export type Kit = 'gym' | 'dumbbells' | 'cables' | 'bodyweight';
export type Level = 'beginner' | 'intermediate' | 'advanced';
export interface Profile { goal: Goal; days: Days; kit: Kit; level: Level }

export const GOAL_NAME: Record<Goal, string> = { cut: 'Cut', bulk: 'Lean bulk', recomp: 'Recomp' };
export const KIT_NAME: Record<Kit, string> = { gym: 'Full gym', dumbbells: 'Dumbbells', cables: 'Cables', bodyweight: 'Bodyweight' };
export const LEVEL_NAME: Record<Level, string> = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };

export interface PlanSlot { key: string; muscle: Muscle; ex: string; sets: number; main: boolean }
export interface PlanSession { name: string; slots: PlanSlot[] }
export interface Block { index: number; sessions: PlanSession[] }

export interface Plan {
  start: string;
  seed: string;
  /** Sessions finished since the plan started. Drives the queue, so a missed day never skips a muscle. */
  done: number;
  /** Weekdays (0 = Sunday) on which a quest is scheduled. */
  trainDays: number[];
  blocks: Block[];
  /** Exercises replaced "Permanently": never picked again. */
  banned: string[];
}

export interface SetLog { ex: string; kg: number; reps: number; at: number }
export interface Target { kg: number; reps: number[]; why: string; fresh: boolean }
export interface Item { key: string; ex: string; count: number; target: Target; sets: SetLog[] }
export interface Session {
  id: string;
  date: string;
  name: string;
  /** Position in the plan queue. */
  n: number;
  /** 'quest' is a planned workout. The other two only exist in data saved by earlier versions. */
  kind: 'quest' | 'penalty' | 'import';
  items: Item[];
  startedAt?: number;
  finishedAt?: number;
  /** Filled in when the session is closed. */
  prs?: Pr[];
}

export interface BodyStats { kg?: number; cm?: number; age?: number; sex?: 'male' | 'female' }
