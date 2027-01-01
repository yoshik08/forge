import { useEffect, useMemo, useState } from 'react';
import { getEx } from '../engine/catalog';
import { addDays, pretty, weekday } from '../engine/dates';
import { nextSession, perBlock } from '../engine/plan';
import { estimateMinutes, itemDone, questDone, setsDone, setsPlanned, tonnage, upcoming, warmup } from '../engine/session';
import type { Item, Session } from '../engine/types';
import { buzz } from '../lib/feedback';
import { kgText, useToday, useWakeLock } from '../lib/hooks';
import { todayState, useForge } from '../store/store';
import { ExerciseSheet, muscleLine } from '../ui/ExerciseSheet';
import { Icon } from '../ui/icons';
import { Bar, Section, Sheet, Stepper, cx } from '../ui/kit';
import { PrSheet } from '../ui/PrSheet';
import { SwapSheet } from '../ui/Swap';
import { repUnit, setText, unitOf } from '../ui/text';

/** The one thing to do right now: weight, reps, confirm. */
function Logger({ item, index, onForm, onSwap, onPr }: { item: Item; index: number; onForm: () => void; onSwap: () => void; onPr: () => void }) {
  const logSet = useForge((s) => s.logSet), first = upcoming(item);
  const [kg, setKg] = useState(first.kg), [reps, setReps] = useState(first.reps);
  const e = getEx(item.ex), n = item.sets.length + 1, ramp = index === 0 && n === 1 ? warmup(item) : [];
  return (
    <div>
      <h2 className="text-[1.7rem]">{e.name}</h2>
      <p className="mt-1 text-sm text-dim">{muscleLine(e)}</p>
      <div className="mt-5 flex gap-6">
        <Stepper size="lg" label="Weight" unit={unitOf(item.ex)} value={kg} step={2.5} max={600} onChange={setKg} />
        <Stepper size="lg" label={e.sec ? 'Seconds' : 'Reps'} unit={repUnit(item.ex)} value={reps} step={e.sec ? 5 : 1} min={1} max={e.sec ? 600 : 100} onChange={(v) => setReps(Math.round(v))} />
      </div>
      <button type="button" className="btn btn-go mt-5 min-h-15 w-full text-lg" onClick={() => { logSet(index, kg, reps); buzz(16); }}>Log set {n} of {Math.max(item.count, n)}</button>
      <div className="mt-2 grid grid-cols-3">
        <button type="button" className="btn btn-bare px-0 text-sm text-ink-2" onClick={onForm} aria-label={`Form guide for ${e.name}`}><Icon name="form" size={17} />Form</button>
        <button type="button" className="btn btn-bare px-0 text-sm text-ink-2" onClick={onSwap}><Icon name="swap" size={17} />Swap</button>
        <button type="button" className="btn btn-bare px-0 text-sm text-ink-2" onClick={onPr}><Icon name="plus" size={17} />Add PR</button>
      </div>
      <p className="mt-1 text-center text-sm text-dim">{item.target.why}{ramp.length > 0 && <> Warm up with <span className="num">{ramp.map((r) => `${kgText(r.kg)} × ${r.reps}`).join(', ')}</span>.</>}</p>
    </div>
  );
}

function SetEditor({ at, onClose }: { at: { item: number; set: number } | null; onClose: () => void }) {
  const active = useForge((s) => s.active), edit = useForge((s) => s.editSet), remove = useForge((s) => s.removeSet);
  const s = at ? active?.items[at.item]?.sets[at.set] : undefined;
  const [draft, setDraft] = useState({ kg: 0, reps: 1 });
  useEffect(() => { if (s) setDraft({ kg: s.kg, reps: s.reps }); }, [at]); // eslint-disable-line
  const e = s ? getEx(s.ex) : null;
  return (
    <Sheet open={!!at && !!e} onClose={onClose} title={e ? `${e.name}, set ${(at?.set ?? 0) + 1}` : ''}>
      {e && at && (
        <>
          <div className="flex gap-6">
            <Stepper label="Weight" unit={unitOf(e.id)} value={draft.kg} step={2.5} max={600} onChange={(kg) => setDraft((d) => ({ ...d, kg }))} />
            <Stepper label={e.sec ? 'Seconds' : 'Reps'} unit={repUnit(e.id)} value={draft.reps} step={e.sec ? 5 : 1} min={1} max={600} onChange={(r) => setDraft((d) => ({ ...d, reps: Math.round(r) }))} />
          </div>
          <div className="mt-6 flex gap-2">
            <button type="button" className="btn btn-bad flex-1" onClick={() => { remove(at.item, at.set); onClose(); }}>Delete set</button>
            <button type="button" className="btn btn-go flex-1" onClick={() => { edit(at.item, at.set, draft.kg, draft.reps); onClose(); }}>Save</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

function Workout({ session }: { session: Session }) {
  const finish = useForge((s) => s.finish), addSet = useForge((s) => s.addSet);
  const firstOpen = session.items.findIndex((i) => !itemDone(i));
  const [chosen, setChosen] = useState<number | null>(null);
  const focus = chosen ?? (firstOpen < 0 ? session.items.length - 1 : firstOpen), item = session.items[focus]!;
  const [form, setForm] = useState<string | null>(null), [swapAt, setSwapAt] = useState<number | null>(null), [edit, setEdit] = useState<{ item: number; set: number } | null>(null), [pr, setPr] = useState<string | null>(null), [ending, setEnding] = useState(false);
  const done = setsDone(session), planned = setsPlanned(session), all = questDone(session);
  // Finishing an exercise moves on to the next open one.
  useEffect(() => { if (chosen !== null && itemDone(session.items[chosen]!)) setChosen(null); }, [done]); // eslint-disable-line
  // Once the first set is logged, the phone stays awake between sets.
  useWakeLock(done > 0 && !all);
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-16">
      <header className="mb-7 lg:col-span-2 lg:mb-2">
        <div className="flex items-end justify-between gap-4">
          <h1 className="text-[2.1rem] lg:text-5xl">{session.name}</h1>
          <p className="num pb-1 text-sm whitespace-nowrap text-dim">{done}/{planned} sets, {estimateMinutes(session)} min</p>
        </div>
        <div className="mt-3"><Bar value={done} max={planned} label="Workout progress" height={3} /></div>
      </header>
      <div className="lg:sticky lg:top-10">
        {all ? (
          <div>
            <h2 className="text-[1.7rem]">All {done} sets done</h2>
            <div className="mt-5 flex gap-2"><button type="button" className="btn min-h-15 flex-1" onClick={() => addSet(focus)}>One more</button><button type="button" className="btn btn-go min-h-15 flex-[2] text-lg" onClick={() => { finish(); buzz(30); }}>Finish workout</button></div>
          </div>
        ) : itemDone(item) ? (
          <div><h2 className="text-[1.7rem]">{getEx(item.ex).name}</h2><p className="mt-1 text-dim">All sets logged.</p><div className="mt-5 flex gap-2"><button type="button" className="btn flex-1" onClick={() => addSet(focus)}>Add a set</button><button type="button" className="btn btn-go flex-1" onClick={() => setChosen(null)}>Next exercise</button></div></div>
        ) : <Logger key={`${item.key}|${item.ex}|${item.sets.length}|${item.target.kg}|${item.target.why}`} item={item} index={focus} onForm={() => setForm(item.ex)} onSwap={() => setSwapAt(focus)} onPr={() => setPr(item.ex)} />}
      </div>
      <div className="mt-9 lg:mt-0">
        <ul>
          {session.items.map((it, i) => {
            const d = itemDone(it);
            return (
              <li key={it.key} className="row">
                <button type="button" onClick={() => setChosen(i)} aria-current={i === focus ? 'step' : undefined} className="flex min-h-14 w-full items-center gap-3 text-left">
                  <span className={cx('min-w-0 flex-1', i === focus ? 'font-semibold' : d ? 'text-dim' : 'text-ink-2')}>{getEx(it.ex).name}</span>
                  {d ? <Icon name="check" size={18} className="text-good" /> : <span className="num text-sm text-dim">{it.sets.length}/{it.count}</span>}
                </button>
                {it.sets.length > 0 && <div className="flex flex-wrap gap-2 pb-3">{it.sets.map((s, n) => <button key={s.at} type="button" className="chip num" onClick={() => setEdit({ item: i, set: n })} aria-label={`Edit set ${n + 1}: ${setText(s)}`}>{setText(s)}</button>)}</div>}
              </li>
            );
          })}
        </ul>
        {done > 0 && !all && <button type="button" className="btn btn-bare mt-3 -ml-4 text-sm text-dim" onClick={() => setEnding(true)}>End early</button>}
      </div>
      <ExerciseSheet id={form} onClose={() => setForm(null)} />
      <SwapSheet item={swapAt} onClose={() => setSwapAt(null)} />
      <SetEditor at={edit} onClose={() => setEdit(null)} />
      <PrSheet at={pr} onClose={() => setPr(null)} />
      <Sheet open={ending} onClose={() => setEnding(false)} title="End this workout?">
        <p className="text-ink-2">Your {done} logged {done === 1 ? 'set is' : 'sets are'} saved. Next time moves on to the following workout.</p>
        <div className="mt-6 flex gap-2"><button type="button" className="btn flex-1" onClick={() => setEnding(false)}>Keep going</button><button type="button" className="btn btn-go flex-1" onClick={() => { setEnding(false); finish(); }}>End workout</button></div>
      </Sheet>
    </div>
  );
}

function NextUp({ day }: { day: string }) {
  const plan = useForge((s) => s.plan)!, profile = useForge((s) => s.profile)!, next = nextSession(plan, profile);
  const when = useMemo(() => { for (let i = 1; i < 8; i++) { const d = addDays(day, i); if (plan.trainDays.includes(weekday(d))) return d; } return addDays(day, 1); }, [day, plan.trainDays]);
  return (
    <Section title={`Next: ${next.name}`} className="mt-10" action={<span className="text-sm text-dim">{when === addDays(day, 1) ? 'Tomorrow' : pretty(when)}</span>}>
      {plan.done > 0 && plan.done % perBlock(profile) === 0 && <p className="mb-2 text-sm text-dim">New four-week block, so the exercises have changed.</p>}
      <ul>{next.slots.map((s) => <li key={s.key} className="row flex min-h-12 items-center justify-between gap-3"><span className="text-ink-2">{getEx(s.ex).name}</span><span className="num shrink-0 text-sm text-dim">{s.sets} sets</span></li>)}</ul>
    </Section>
  );
}

export function TrainPage() {
  const s = useForge(), day = useToday(), openToday = s.openToday;
  useEffect(() => { openToday(); }, [day, openToday]);
  const state = todayState(s, day), scene = s.active?.id ?? state;
  useEffect(() => { scrollTo(0, 0); }, [scene]);
  if (s.active) return <Workout key={s.active.id} session={s.active} />;
  const last = [...s.history].reverse().find((h) => h.kind === 'quest' && h.date === day), sets = last?.items.flatMap((i) => i.sets) ?? [];
  const mins = last?.startedAt && last.finishedAt ? Math.max(1, Math.round((last.finishedAt - last.startedAt) / 60000)) : 0;
  return (
    <div className="mx-auto max-w-xl">
      {state === 'cleared' && last ? (
        <>
          <h1 className="text-[2.6rem]">{last.name}, done.</h1>
          <dl className="mt-6 grid grid-cols-3 gap-3">
            {([[String(sets.length), 'sets'], [Math.round(tonnage(sets)).toLocaleString(), 'kg moved'], [String(mins), 'minutes']] as const).map(([v, k]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="mt-1 text-sm text-dim">{k}</dt><dd className="figure text-[1.9rem]">{v}</dd></div>)}
          </dl>
          {!!last.prs?.length && <Section title={last.prs.length === 1 ? 'New PR' : `${last.prs.length} new PRs`} className="mt-9"><ul>{last.prs.map((p) => <li key={p.ex} className="row py-3"><p className="font-semibold">{getEx(p.ex).name}</p><p className="text-sm text-good">{p.text}</p></li>)}</ul></Section>}
        </>
      ) : <><h1 className="text-[2.6rem]">Rest day.</h1><p className="mt-3 text-dim">Nothing to do. If you want to train anyway, the next workout moves up.</p></>}
      <NextUp day={day} />
      <button type="button" className="btn mt-6 min-h-13 w-full" onClick={() => openToday(true)}>{state === 'cleared' ? 'Train again today' : 'Train today'}</button>
    </div>
  );
}
