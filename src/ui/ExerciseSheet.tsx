import { lazy, Suspense, useEffect, useState } from 'react';
import { EQUIP_NAME, getEx } from '../engine/catalog';
import { MUSCLE_NAME, PATTERN_NAME, type Exercise, type Muscle } from '../engine/types';
import { use3D } from '../lib/device';
import { useForge } from '../store/store';
import { DEMO } from '../three/demos';
import { BodyMap } from './BodyMap';
import { Sheet } from './kit';

const FormScene = lazy(() => import('../three/FormScene'));
const PHASES = ['Lower', 'Pause', 'Lift', 'Hold'];
const paint = (e: Exercise) => (m: Muscle) => {
  const c = e.credit[m];
  return c === 1 ? { color: '#00e5ff', glow: true } : c ? { color: '#0e6f86' } : null;
};
export const muscleLine = (e: Exercise) => {
  const names = (v: number) => (Object.keys(e.credit) as Muscle[]).filter((m) => e.credit[m] === v && m !== e.primary).map((m) => MUSCLE_NAME[m]);
  return [MUSCLE_NAME[e.primary], ...names(1)].join(', ');
};

export function ExerciseSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [shown, setShown] = useState(id);
  useEffect(() => { if (id) setShown(id); }, [id]);
  const e = shown ? getEx(shown) : null;
  const [steps, setSteps] = useState<Record<string, string[]> | null>(null);
  useEffect(() => { if (id && !steps) void import('../data/steps.json').then((m) => setSteps(m.default as Record<string, string[]>)); }, [id, steps]);
  const show3D = use3D(useForge((s) => s.settings.view3d)), demo = e && show3D ? DEMO[e.id] : undefined;
  const helpers = e ? (Object.keys(e.credit) as Muscle[]).filter((m) => e.credit[m] === 0.5).map((m) => MUSCLE_NAME[m]) : [];
  const open = !!id;
  return (
    <Sheet open={open} onClose={onClose} title={e?.name ?? ''}>
      {e && (
        <div className="space-y-5">
          {demo && open && (
            <div className="relative -mx-4 -mt-4 h-80 overflow-hidden border-b border-hair bg-void">
              <Suspense fallback={null}><FormScene key={e.id} lift={demo[0]} load={demo[1]} ex={e} className="h-full" /></Suspense>
              <p className="pointer-events-none absolute bottom-2 left-4 text-xs text-dim">Drag to turn. Moves at the tempo below.</p>
            </div>
          )}
          <div className="flex items-center gap-4">
            <div className="flex w-36 shrink-0 gap-1"><BodyMap view="front" paint={paint(e)} className="w-1/2" /><BodyMap view="back" paint={paint(e)} className="w-1/2" /></div>
            <dl className="min-w-0 space-y-2 text-sm">
              <div><dt className="text-dim">Main</dt><dd className="font-semibold">{muscleLine(e)}</dd></div>
              {helpers.length > 0 && <div><dt className="text-dim">Helps</dt><dd>{helpers.join(', ')}</dd></div>}
              <div><dt className="text-dim">Type</dt><dd>{PATTERN_NAME[e.pattern]}, {EQUIP_NAME[e.equip].toLowerCase()}</dd></div>
            </dl>
          </div>
          <ol className="space-y-2.5">
            {e.cues.map((c, i) => <li key={c} className="flex gap-3"><span className="num w-5 shrink-0 text-cyan">{i + 1}</span><span>{c}</span></li>)}
          </ol>
          {e.sec ? <p className="text-sm text-dim">Timed. Hold or move with control for the seconds shown.</p> : (
            <div>
              <h3 className="mb-2 font-semibold">Tempo <span className="num text-cyan">{e.tempo}</span></h3>
              <ul className="grid grid-cols-4 gap-2 text-center">
                {e.tempo.split('-').map((s, i) => <li key={i} className="border border-hair py-2"><span className="num block text-xl">{s}<span className="text-sm text-dim">s</span></span><span className="text-xs text-dim">{PHASES[i]}</span></li>)}
              </ul>
            </div>
          )}
          {steps?.[e.id] && (
            <details className="border-t border-hair pt-3">
              <summary className="min-h-11 cursor-pointer content-center font-semibold">Full step-by-step</summary>
              <ol className="list-decimal space-y-2 pt-1 pl-5 text-dim">{steps[e.id]!.map((s, i) => <li key={i}>{s}</li>)}</ol>
              <p className="pt-3 text-xs text-dim">Text from free-exercise-db (The Unlicense).</p>
            </details>
          )}
        </div>
      )}
    </Sheet>
  );
}
