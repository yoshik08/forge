import { useMemo, useState } from 'react';
import { getEx } from '../engine/catalog';
import { pretty } from '../engine/dates';
import { blockIndex, weeklyCredits, weeklyFloor, weekInBlock } from '../engine/plan';
import { setsDone, tonnage } from '../engine/session';
import { MUSCLES, MUSCLE_NAME, type Muscle } from '../engine/types';
import { lastWeek } from '../engine/volume';
import { kgText, useToday } from '../lib/hooks';
import { useForge } from '../store/store';
import { BodyMap } from '../ui/BodyMap';
import { Bar, Panel, Sheet } from '../ui/kit';

const shade = (share: number) => (share <= 0 ? null : { color: share >= 1 ? '#00e5ff' : share >= 0.5 ? '#0aa1b8' : '#10566b', glow: share >= 1 });

export function HunterPage() {
  const history = useForge((s) => s.history), active = useForge((s) => s.active), plan = useForge((s) => s.plan)!, profile = useForge((s) => s.profile)!;
  const day = useToday();
  const done = useMemo(() => lastWeek(active ? [...history, active] : history, day), [history, active, day]);
  const block = plan.blocks.find((b) => b.index === blockIndex(plan, profile))!;
  const planned = useMemo(() => weeklyCredits(block.sessions), [block]);
  const [pick, setPick] = useState<Muscle | null>(null);
  const [openSession, setOpen] = useState<string | null>(null);
  const recent = [...history].reverse().slice(0, 12);
  const shown = history.find((h) => h.id === openSession);
  const paint = (m: Muscle) => shade(planned[m] ? done[m] / planned[m] : 0);
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="space-y-8">
        <Panel title="Muscle balance">
          <p className="text-sm text-dim">Sets in the last 7 days against this block's weekly plan. Helpers count half.</p>
          <div className="mx-auto my-4 flex max-w-xs gap-3"><BodyMap view="front" paint={paint} onPick={setPick} picked={pick} className="w-1/2" /><BodyMap view="back" paint={paint} onPick={setPick} picked={pick} className="w-1/2" /></div>
          <ul className="space-y-2.5">
            {MUSCLES.map((m) => (
              <li key={m} className={pick === m ? 'bg-cyan/10 p-2' : ''}>
                <div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{MUSCLE_NAME[m]}{m === 'midBack' && <span className="font-normal text-dim"> (lats)</span>}</span><span className="num text-dim"><span className="text-ink">{done[m]}</span>/{planned[m]}</span></div>
                <Bar value={done[m]} max={planned[m] || 1} label={`${MUSCLE_NAME[m]} weekly sets`} height={5} />
                {planned[m] < weeklyFloor(m, profile) && <p className="mt-1 text-xs text-crimson-lit">Your equipment limits direct {MUSCLE_NAME[m].toLowerCase()} work.</p>}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <div className="space-y-8">
        <Panel title={`Block ${block.index + 1}`} tone="quiet">
          <p className="text-sm text-dim">Week <span className="num">{weekInBlock(plan, profile)}</span> of 4. Exercises rotate when the block ends.</p>
          <div className="mt-3 space-y-4">
            {block.sessions.map((s, i) => {
              const now = plan.done % profile.days;
              return (
                <div key={s.name}>
                  <h3 className="flex items-center justify-between font-semibold">{s.name}<span className="text-sm font-normal text-dim">{i < now ? 'Done this week' : i === now ? 'Up next' : ''}</span></h3>
                  <p className="mt-0.5 text-sm text-dim">{s.slots.map((x) => getEx(x.ex).name).join(', ')}</p>
                </div>
              );
            })}
          </div>
        </Panel>
        <Panel title="Quest log" tone="quiet">
          {recent.length === 0 ? <p className="text-dim">Your finished quests will show up here.</p> : (
            <ul className="-my-1">
              {recent.map((h) => (
                <li key={h.id} className="border-b border-hair last:border-0">
                  <button type="button" className="flex min-h-13 w-full items-center justify-between gap-3 text-left" onClick={() => setOpen(h.id)}>
                    <span><span className="block font-semibold">{h.name}</span><span className="text-sm text-dim">{pretty(h.date)}</span></span>
                    <span className="num text-right text-sm text-dim">{setsDone(h)} sets<br />{Math.round(tonnage(h.items.flatMap((i) => i.sets))).toLocaleString()} kg</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Sheet open={!!openSession} onClose={() => setOpen(null)} title={shown ? `${shown.name}, ${pretty(shown.date)}` : 'Quest'}>
        <ul className="space-y-3">
          {shown?.items.filter((i) => i.sets.length).map((i) => <li key={i.key}><h3 className="font-semibold">{getEx(i.sets[0]!.ex).name}</h3><p className="num text-sm text-dim">{i.sets.map((s) => (s.kg > 0 ? `${kgText(s.kg)}×${s.reps}` : s.reps)).join('  ')}</p></li>)}
        </ul>
      </Sheet>
    </div>
  );
}
