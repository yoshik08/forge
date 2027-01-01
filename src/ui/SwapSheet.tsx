import { useEffect, useMemo, useState } from 'react';
import { EQUIP_NAME } from '../engine/catalog';
import { swapOptions } from '../engine/swap';
import { KIT_NAME, MUSCLE_NAME, type Kit } from '../engine/types';
import { buzz } from '../lib/feedback';
import { useForge } from '../store/store';
import { muscleLine } from './ExerciseSheet';
import { Icon } from './icons';
import { Segmented, Sheet } from './kit';
import { getEx } from '../engine/catalog';

const KITS = Object.entries(KIT_NAME) as [Kit, string][];
export function SwapSheet({ item, onClose }: { item: number | null; onClose: () => void }) {
  const active = useForge((s) => s.active), profile = useForge((s) => s.profile), banned = useForge((s) => s.plan?.banned);
  const swap = useForge((s) => s.swap);
  const [kit, setKit] = useState<Kit>(profile?.kit ?? 'gym');
  const [when, setWhen] = useState<'today' | 'forever'>('today');
  const it = item === null ? null : active?.items[item];
  const [id, setId] = useState<string | null>(null);
  useEffect(() => { if (it) { setId(it.ex); setKit(profile?.kit ?? 'gym'); setWhen('today'); } }, [item]); // eslint-disable-line
  const list = useMemo(() => (id && profile ? swapOptions(id, kit, profile.level, [...(banned ?? []), ...(active?.items.map((x) => x.ex) ?? [])]) : []), [id, kit, profile, banned, active]);
  const from = id ? getEx(id) : null;
  const fits = list.filter((o) => o.inKit).length;
  return (
    <Sheet open={item !== null} onClose={onClose} title={from ? `Swap ${from.name}` : 'Swap'}>
      <div className="space-y-4">
        <Segmented label="How long" value={when} onChange={setWhen} options={[['today', 'Just Today'], ['forever', 'Permanently']]} />
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Equipment filter">
          {KITS.map(([k, name]) => <button key={k} type="button" className="chip" aria-pressed={k === kit} onClick={() => setKit(k)}>{name}</button>)}
        </div>
        {from && fits < 3 && <p className="text-sm text-dim">{fits === 0 ? `No ${KIT_NAME[kit].toLowerCase()} move trains ${MUSCLE_NAME[from.primary].toLowerCase()} directly.` : `Only ${fits} fit this filter.`} The closest others are marked.</p>}
        <ul className="space-y-2">
          {list.map(({ ex, inKit }) => (
            <li key={ex.id}>
              <button type="button" className="btn min-h-16 w-full justify-between py-2 text-left" onClick={() => { if (item !== null) { swap(item, ex.id, when === 'forever'); buzz(); onClose(); } }}>
                <span className="min-w-0"><span className="block">{ex.name}</span><span className="block text-sm font-normal text-dim">{muscleLine(ex)}</span></span>
                <span className="flex shrink-0 items-center gap-2 text-sm font-normal text-dim"><span className={inKit ? '' : 'border border-crimson/60 px-1.5 text-crimson-lit'}>{inKit ? '' : 'Needs '}{EQUIP_NAME[ex.equip].toLowerCase()}</span><Icon name="chevron" size={16} /></span>
              </button>
            </li>
          ))}
        </ul>
        <p className="text-sm text-dim">{when === 'today' ? 'Your plan goes back to normal next time.' : 'Replaces it in this block and never picks it again. Undo this in System.'}</p>
      </div>
    </Sheet>
  );
}
