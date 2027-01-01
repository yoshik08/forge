// Kept apart from the 3D code so the main bundle can ask "is there a demo?" without loading three.js.
import type { LiftId, Load } from './lifts';

/** Exercises whose movement matches one of the ten animations exactly, with the load they use. */
export const DEMO: Readonly<Record<string, [LiftId, Load]>> = {
  Barbell_Squat: ['squat', 'barbell'], Goblet_Squat: ['squat', 'dumbbell'], Bodyweight_Squat: ['squat', 'none'],
  'Barbell_Bench_Press_-_Medium_Grip': ['bench', 'barbell'], Dumbbell_Bench_Press: ['bench', 'dumbbell'],
  Barbell_Deadlift: ['deadlift', 'barbell'],
  Standing_Military_Press: ['ohp', 'barbell'], Standing_Dumbbell_Press: ['ohp', 'dumbbell'],
  'Bent_Over_Barbell_Row': ['row', 'barbell'], 'Bent_Over_Two-Dumbbell_Row': ['row', 'dumbbell'],
  Pullups: ['pullup', 'none'],
  Dumbbell_Lunges: ['lunge', 'dumbbell'],
  Romanian_Deadlift: ['rdl', 'barbell'], 'v4-db-rdl': ['rdl', 'dumbbell'],
  Barbell_Curl: ['curl', 'barbell'], Dumbbell_Bicep_Curl: ['curl', 'dumbbell'],
  Triceps_Pushdown: ['pushdown', 'cable'],
};
