import { useMemo } from 'react';
import { daysBetween } from '../engine/dates';
import { AURAS, gateProgress, type AuraId, type Gate } from '../engine/gates';
import { useToday } from '../lib/hooks';
import { gateContext, useForge } from '../store/store';
import { Icon } from '../ui/icons';
import { Bar, Panel, cx } from '../ui/kit';

const LABEL = { weekly: 'Weekly gate', monthly: 'Monthly gate', red: 'Three-week gate' } as const;
function GateCard({ g, now, day }: { g: Gate; now: number; day: string }) {
  const left = daysBetween(day, g.to), red = g.kind === 'red', color = red ? 'var(--color-crimson)' : g.kind === 'monthly' ? 'var(--color-violet)' : 'var(--color-cyan)';
  return (
    <Panel tone={red ? 'crimson' : g.kind === 'monthly' ? 'violet' : 'cyan'}>
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-sm text-dim">{LABEL[g.kind]}</p><h2 className="text-2xl font-semibold">{g.title}</h2></div>
        <p className="num shrink-0 text-sm">{g.doneAt ? <span className="flex items-center gap-1 font-sans font-semibold text-cyan"><Icon name="check" size={18} />Cleared</span> : <span className="text-dim">{left <= 0 ? 'Last day' : `${left} ${left === 1 ? 'day' : 'days'} left`}</span>}</p>
      </div>
      <p className="mt-1">{g.text}</p>
      <div className="mt-3"><Bar value={g.doneAt ? 1 : now} max={g.doneAt ? 1 : g.goal} color={color} label={g.title} /></div>
      <div className="mt-2 flex flex-wrap justify-between gap-x-4 text-sm text-dim">
        <span className="num">{g.doneAt ? g.goal.toLocaleString() : Math.min(now, g.goal).toLocaleString()}/{g.goal.toLocaleString()} {g.unit}</span>
        <span>+{g.xp} XP{g.award?.aura && `, ${AURAS[g.award.aura].name} aura`}{g.award?.title && `, "${g.award.title}"`}</span>
      </div>
    </Panel>
  );
}

export function GatesPage() {
  const s = useForge(), day = useToday();
  const c = useMemo(() => gateContext(s, day), [s.history, s.plan, s.profile, s.body, day]); // eslint-disable-line
  if (!c) return null;
  const order = { red: 0, weekly: 1, monthly: 2 };
  const open = s.gates.filter((g) => g.to >= day).sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || order[a.kind] - order[b.kind]);
  const cleared = s.gates.filter((g) => g.doneAt).length, hasRed = open.some((g) => g.kind === 'red');
  return (
    <div>
      <header className="mb-6"><p className="text-sm font-semibold text-cyan">{cleared} cleared</p><h1 className="text-4xl leading-none font-semibold lg:text-5xl">Dungeon Gates</h1></header>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          {open.map((g) => <GateCard key={g.id} g={g} now={gateProgress(g, c)} day={day} />)}
          {!hasRed && <p className="border-l-2 border-crimson/60 pl-3 text-sm text-dim">A Red Gate opens once you have trained three weeks in a row, because it asks you to beat your own last three weeks.</p>}
        </div>
        <div className="space-y-8">
          <Panel title="Aura" tone="quiet">
            <ul className="space-y-2">
              {(Object.keys(AURAS) as AuraId[]).map((a) => {
                const own = s.auras.includes(a);
                return (
                  <li key={a}><button type="button" disabled={!own} aria-pressed={s.aura === a} onClick={() => s.wear({ aura: a })} className={cx('btn min-h-14 w-full justify-between', s.aura === a && 'border-cyan! bg-cyan/13!')}>
                    <span className="text-left"><span className="block">{AURAS[a].name}</span><span className="block text-sm font-normal text-dim">{AURAS[a].how}</span></span>
                    {!own ? <Icon name="lock" size={18} /> : s.aura === a ? <span className="text-sm text-cyan">Worn</span> : <span className="text-sm text-dim">Wear</span>}
                  </button></li>
                );
              })}
            </ul>
            <p className="mt-3 text-sm text-dim">Auras show in Hunter Mode from C-Rank up.</p>
          </Panel>
          <Panel title="Title" tone="quiet">
            {s.titles.length === 0 ? <p className="text-dim">Monthly and Red Gates award titles to wear under your rank.</p> : (
              <div className="flex flex-wrap gap-2"><button type="button" className="chip" aria-pressed={s.title === null} onClick={() => s.wear({ title: null })}>None</button>{s.titles.map((t) => <button key={t} type="button" className="chip" aria-pressed={s.title === t} onClick={() => s.wear({ title: t })}>{t}</button>)}</div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
