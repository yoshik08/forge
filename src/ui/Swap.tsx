import { useEffect, useMemo, useState } from 'react';
import { EQUIP_NAME, getEx } from '../engine/catalog';
import { swapOptions } from '../engine/swap';
import { KIT_NAME, MUSCLE_NAME, type Kit } from '../engine/types';
import { buzz } from '../lib/feedback';
import { useForge } from '../store/store';
import { muscleLine } from './ExerciseSheet';
import { Segmented, Sheet } from './kit';

const KITS = Object.entries(KIT_NAME) as [Kit, string][];
export function SwapSheet({ item, onClose }: { item: number | null; onClose: () => void }) {
  const active = useForge((s) => s.active), profile = useForge((s) => s.profile), banned = useForge((s) => s.plan?.banned), swap = useForge((s) => s.swap);
  const [kit, setKit] = useState<Kit>(profile?.kit ?? 'gym'), [when, setWhen] = useState<'today' | 'forever'>('today');
  const id = item === null ? null : active?.items[item]?.ex ?? null, from = id ? getEx(id) : null;
  useEffect(() => { if (item !== null) { setKit(profile?.kit ?? 'gym'); setWhen('today'); } }, [item]); // eslint-disable-line
  const list = useMemo(() => (id && profile ? swapOptions(id, kit, profile.level, [...(banned ?? []), ...(active?.items.map((x) => x.ex) ?? [])]) : []), [id, kit, profile, banned, active]);
  const fits = list.filter((o) => o.inKit).length;
  return (
    <Sheet open={item !== null} onClose={onClose} title={from ? `Swap ${from.name}` : 'Swap'}>
      <Segmented label="How long" value={when} onChange={setWhen} options={[['today', 'Just today'], ['forever', 'Permanently']]} />
      <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1" role="group" aria-label="Equipment">
        {KITS.map(([k, name]) => <button key={k} type="button" className="chip shrink-0" aria-pressed={k === kit} onClick={() => setKit(k)}>{name}</button>)}
      </div>
      {from && fits < 3 && <p className="mt-3 text-sm text-dim">{fits === 0 ? `No ${KIT_NAME[kit].toLowerCase()} move trains ${MUSCLE_NAME[from.primary].toLowerCase()} directly.` : `Only ${fits} fit this filter.`} The closest others are listed too.</p>}
      <ul className="mt-2">
        {list.map(({ ex, inKit }) => (
          <li key={ex.id} className="row"><button type="button" className="flex min-h-16 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => { if (item !== null) { swap(item, ex.id, when === 'forever'); buzz(); onClose(); } }}>
            <span className="min-w-0"><span className="block font-semibold">{ex.name}</span><span className="block text-sm text-dim">{muscleLine(ex)}</span></span>
            <span className={`shrink-0 text-sm ${inKit ? 'text-dim' : 'text-warn'}`}>{inKit ? '' : 'Needs '}{EQUIP_NAME[ex.equip].toLowerCase()}</span>
          </button></li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-dim">{when === 'today' ? 'Your plan goes back to normal next time.' : 'Never picked again. You can undo this in Settings.'}</p>
    </Sheet>
  );
}
