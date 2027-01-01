import { getEx } from '../engine/catalog';
import type { SetLog } from '../engine/types';
import { kgText } from '../lib/hooks';

export const setText = (s: Pick<SetLog, 'ex' | 'kg' | 'reps'>) => { const e = getEx(s.ex); return s.kg > 0 ? `${kgText(s.kg)} × ${s.reps}${e.sec ? 's' : ''}` : `${s.reps}${e.sec ? 's' : ''}`; };
export const unitOf = (ex: string) => { const e = getEx(ex); return e.assist ? 'kg of help' : e.bw ? 'kg added' : e.equip === 'dumbbell' && !e.sec ? 'kg each' : 'kg'; };
export const repUnit = (ex: string) => { const e = getEx(ex); return e.sec ? 'seconds' : e.uni ? 'reps a side' : 'reps'; };
