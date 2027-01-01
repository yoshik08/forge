import { useEffect, useMemo, useState } from 'react';
import { EQUIP_NAME, EXERCISES, getEx } from '../engine/catalog';
import { MUSCLE_NAME } from '../engine/types';
import { buzz } from '../lib/feedback';
import { useForge } from '../store/store';
import { Icon } from './icons';
import { Sheet, Stepper } from './kit';
import { repUnit, unitOf } from './text';

const COMMON = ['Barbell_Bench_Press_-_Medium_Grip', 'Barbell_Squat', 'Barbell_Deadlift', 'Standing_Military_Press', 'Bent_Over_Barbell_Row', 'Pullups', 'Incline_Dumbbell_Press', 'Romanian_Deadlift', 'Leg_Press', 'Wide-Grip_Lat_Pulldown', 'Barbell_Curl', 'Dips_-_Chest_Version'];
const TRAINABLE = EXERCISES.filter((e) => e.equip !== 'band');

/** Pick a lift, enter the best you have done, save. `at` is null when closed, '' to pick a lift, or a lift to start on. */
export function PrSheet({ at, onClose }: { at: string | null; onClose: () => void }) {
  const bests = useForge((s) => s.bests), save = useForge((s) => s.saveBest), remove = useForge((s) => s.removeBest);
  const [ex, setEx] = useState(''), [q, setQ] = useState(''), [kg, setKg] = useState(0), [reps, setReps] = useState(1);
  const pick = (id: string) => { const b = bests[id], e = getEx(id); setEx(id); setKg(b?.kg ?? (e.bw || e.sec ? 0 : e.start ?? 20)); setReps(b?.reps ?? (e.sec ? 30 : e.bw ? 8 : 5)); };
  useEffect(() => { if (at === null) return; setQ(''); if (at) pick(at); else setEx(''); }, [at]); // eslint-disable-line
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return COMMON.map(getEx);
    return TRAINABLE.filter((e) => { const t = `${e.name} ${MUSCLE_NAME[e.primary]} ${EQUIP_NAME[e.equip]}`.toLowerCase(); return words.every((w) => t.includes(w)); }).sort((a, b) => a.tier - b.tier || a.name.length - b.name.length).slice(0, 30);
  }, [q]);
  const e = ex ? getEx(ex) : null;
  return (
    <Sheet open={at !== null} onClose={onClose} title={e ? e.name : 'Add a PR'}>
      {e ? (
        <div>
          <p className="mb-4 text-sm text-dim">Your best set so far. It sets your starting weight and the number to beat. It doesn't count as training.</p>
          <div className="flex gap-6">
            <Stepper label="Weight" unit={unitOf(ex)} value={kg} step={2.5} max={600} onChange={setKg} />
            <Stepper label={e.sec ? 'Seconds' : 'Reps'} unit={repUnit(ex)} value={reps} step={e.sec ? 5 : 1} min={1} max={e.sec ? 600 : 100} onChange={(n) => setReps(Math.round(n))} />
          </div>
          <button type="button" className="btn btn-go mt-6 min-h-14 w-full text-lg" onClick={() => { save({ ex, kg, reps }); buzz(); onClose(); }}>Save PR</button>
          <div className="mt-2 flex justify-center gap-2">
            {!at && <button type="button" className="btn btn-bare text-dim" onClick={() => setEx('')}>Pick another lift</button>}
            {bests[ex] && <button type="button" className="btn btn-bare text-bad" onClick={() => { remove(ex); onClose(); }}>Remove</button>}
          </div>
        </div>
      ) : (
        <div>
          <input className="field" type="search" placeholder="Search lifts" aria-label="Search lifts" value={q} onChange={(x) => setQ(x.target.value)} />
          <ul className="mt-2">
            {list.map((x) => (
              <li key={x.id} className="row"><button type="button" className="flex min-h-14 w-full items-center justify-between gap-3 text-left" onClick={() => pick(x.id)}>
                <span><span className="block font-semibold">{x.name}</span><span className="block text-sm text-dim">{MUSCLE_NAME[x.primary]}</span></span><Icon name="chevron" size={18} className="shrink-0 text-dim" />
              </button></li>
            ))}
          </ul>
          {list.length === 0 && <p className="py-6 text-center text-dim">No lift matches that.</p>}
        </div>
      )}
    </Sheet>
  );
}
