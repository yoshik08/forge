import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { getEx } from '../engine/catalog';
import { addDays, pretty, weekday } from '../engine/dates';
import { levelFor } from '../engine/progress';
import { rankName } from '../engine/ranks';
import { blockIndex, nextSession, perBlock, weekInBlock } from '../engine/plan';
import { estimateMinutes, itemDone, questDone, setsDone, setsPlanned, tonnage, upcoming, warmup } from '../engine/session';
import type { Item, Session, SetLog } from '../engine/types';
import { buzz, chime } from '../lib/feedback';
import { kgText, useToday, useWakeLock } from '../lib/hooks';
import { todayState, totalXp, useForge } from '../store/store';
import { ExerciseSheet, muscleLine } from '../ui/ExerciseSheet';
import { Icon } from '../ui/icons';
import { Bar, Panel, Sheet, Stepper, cx } from '../ui/kit';
import { PenaltyQuest } from '../ui/Penalty';
import { SwapSheet } from '../ui/SwapSheet';

const setText = (s: SetLog) => { const e = getEx(s.ex); return s.kg > 0 ? `${kgText(s.kg)}×${s.reps}` : `${s.reps}${e.sec ? 's' : ''}`; };
const unitOf = (ex: string) => { const e = getEx(ex); return e.assist ? 'kg of help' : e.equip === 'dumbbell' && !e.sec ? 'kg each' : 'kg'; };
const repUnit = (ex: string) => { const e = getEx(ex); return e.sec ? 'seconds' : e.uni ? 'reps a side' : 'reps'; };

/** The one thing to do right now: weight, reps, confirm. */
function Logger({ item, index, onForm, onSwap }: { item: Item; index: number; onForm: () => void; onSwap: () => void }) {
  const logSet = useForge((s) => s.logSet);
  const first = upcoming(item);
  const [kg, setKg] = useState(first.kg);
  const [reps, setReps] = useState(first.reps);
  const e = getEx(item.ex), n = item.sets.length + 1;
  const ramp = index === 0 && item.sets.length === 0 ? warmup(item) : [];
  const done = () => { logSet(index, kg, reps); chime('set'); buzz(18); };
  return (
    <div>
      <h2 className="text-2xl leading-tight font-semibold">{e.name}</h2>
      <div className="mt-1.5 flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm text-dim">{muscleLine(e)}</p>
        <div className="flex shrink-0 gap-2">
          <button type="button" className="btn px-3 text-sm" onClick={onForm} aria-label={`Form guide for ${e.name}`}><Icon name="form" size={18} />Form</button>
          <button type="button" className="btn px-3 text-sm" onClick={onSwap}><Icon name="swap" size={18} />Swap</button>
        </div>
      </div>
      <p className="mt-3 border-l-2 border-cyan/60 pl-3 text-sm">{item.target.why}</p>
      {ramp.length > 0 && <p className="mt-2 pl-3.5 text-sm text-dim">Warm up first: <span className="num">{ramp.map((r) => `${kgText(r.kg)}×${r.reps}`).join(', ')}</span></p>}
      <div className="mt-3 flex gap-4">
        <Stepper label="Weight" unit={unitOf(item.ex)} value={kg} step={2.5} max={600} onChange={setKg} />
        <div className="w-px bg-hair" />
        <Stepper label={e.sec ? 'Seconds' : 'Reps'} unit={repUnit(item.ex)} value={reps} step={e.sec ? 5 : 1} min={1} max={e.sec ? 600 : 100} onChange={(v) => setReps(Math.round(v))} />
      </div>
      <button type="button" className="btn btn-go mt-4 min-h-16 w-full text-xl" onClick={done}><Icon name="check" size={24} strokeWidth={2.6} />Set {n} done</button>
    </div>
  );
}

function SetEditor({ at, onClose }: { at: { item: number; set: number } | null; onClose: () => void }) {
  const active = useForge((s) => s.active), edit = useForge((s) => s.editSet), remove = useForge((s) => s.removeSet);
  const s = at ? active?.items[at.item]?.sets[at.set] : undefined;
  const [draft, setDraft] = useState({ kg: 0, reps: 1, ex: '' });
  useEffect(() => { if (s) setDraft({ kg: s.kg, reps: s.reps, ex: s.ex }); }, [at]); // eslint-disable-line
  const e = draft.ex ? getEx(draft.ex) : null;
  return (
    <Sheet open={!!at} onClose={onClose} title={e ? `${e.name}, set ${(at?.set ?? 0) + 1}` : 'Set'}>
      {e && (
        <>
          <div className="flex gap-4">
            <Stepper label="Weight" unit={unitOf(e.id)} value={draft.kg} step={2.5} max={600} onChange={(kg) => setDraft((d) => ({ ...d, kg }))} />
            <Stepper label={e.sec ? 'Seconds' : 'Reps'} unit={repUnit(e.id)} value={draft.reps} step={e.sec ? 5 : 1} min={1} max={600} onChange={(r) => setDraft((d) => ({ ...d, reps: Math.round(r) }))} />
          </div>
          <div className="mt-5 flex gap-2">
            <button type="button" className="btn btn-red flex-1" onClick={() => { if (at) remove(at.item, at.set); onClose(); }}>Delete set</button>
            <button type="button" className="btn btn-go flex-1" onClick={() => { if (at) edit(at.item, at.set, draft.kg, draft.reps); onClose(); }}>Save</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

function Goals({ session, focus, onFocus, onSet }: { session: Session; focus: number; onFocus: (i: number) => void; onSet: (item: number, set: number) => void }) {
  return (
    <ul className="-mx-1">
      {session.items.map((it, i) => {
        const e = getEx(it.ex), done = itemDone(it), here = i === focus;
        return (
          <li key={it.key} className={cx('border-b border-hair last:border-0', here && 'bg-cyan/7')}>
            <button type="button" onClick={() => onFocus(i)} aria-current={here ? 'step' : undefined} className="flex min-h-13 w-full items-center gap-3 px-2 text-left">
              <span className={cx('grid size-5 shrink-0 place-items-center border', done ? 'border-cyan bg-cyan text-void' : here ? 'border-cyan' : 'border-dim/50')}>{done && <Icon name="check" size={14} strokeWidth={3} />}</span>
              <span className={cx('min-w-0 flex-1', done && 'text-dim')}>{e.name}</span>
              <span className={cx('num text-sm', done ? 'text-cyan' : 'text-dim')}>[{it.sets.length}/{it.count}]</span>
            </button>
            {it.sets.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-2 pb-2.5 pl-10">
                {it.sets.map((s, n) => (
                  <motion.button key={s.at} type="button" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="num min-h-9 border border-cyan/35 bg-cyan/8 px-2.5 text-sm" onClick={() => onSet(i, n)}
                    aria-label={`Edit set ${n + 1}: ${setText(s)}`}>{setText(s)}</motion.button>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ActiveQuest({ session }: { session: Session }) {
  const finish = useForge((s) => s.finish), addSet = useForge((s) => s.addSet), plan = useForge((s) => s.plan)!, profile = useForge((s) => s.profile)!;
  const firstOpen = session.items.findIndex((i) => !itemDone(i));
  const [chosen, setChosen] = useState<number | null>(null);
  const focus = chosen ?? (firstOpen < 0 ? session.items.length - 1 : firstOpen);
  const item = session.items[focus]!;
  const [form, setForm] = useState<string | null>(null), [swapAt, setSwapAt] = useState<number | null>(null), [edit, setEdit] = useState<{ item: number; set: number } | null>(null), [ending, setEnding] = useState(false);
  const done = setsDone(session), planned = setsPlanned(session), all = questDone(session);
  // Finishing an exercise moves on to the next open one.
  useEffect(() => { if (chosen !== null && itemDone(session.items[chosen]!)) setChosen(null); }, [done]); // eslint-disable-line
  // Once the first set is logged, the phone stays awake between sets.
  useWakeLock(done > 0 && !all);
  const end = () => { finish(); chime('clear'); buzz([30, 40, 30, 40, 90]); setEnding(false); };
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-8">
      <header className="mb-5 lg:col-span-2">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-cyan">Daily Quest</p>
            <h1 className="text-4xl leading-none font-semibold lg:text-5xl">{session.name}</h1>
          </div>
          <p className="text-right text-sm text-dim"><span className="num">{done}/{planned}</span> sets<br />about <span className="num">{estimateMinutes(session)}</span> min</p>
        </div>
        <div className="mt-3"><Bar value={done} max={planned} label="Quest progress" height={6} /></div>
      </header>
      <div className="lg:order-2 lg:sticky lg:top-8">
        {all ? (
          <Panel title="Quest complete">
            <p className="text-lg">All {done} sets done. Lock it in to move your plan forward.</p>
            <div className="mt-4 flex gap-2">
              <button type="button" className="btn flex-1" onClick={() => addSet(focus)}>One more set</button>
              <button type="button" className="btn btn-go flex-[2] text-lg" onClick={end}>Clear quest</button>
            </div>
          </Panel>
        ) : (
          <Panel>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={`${item.key}-${item.ex}`} initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -30, opacity: 0 }} transition={{ duration: 0.16 }}>
                {itemDone(item)
                  ? <div><h2 className="text-2xl font-semibold">{getEx(item.ex).name}</h2><p className="mt-2 text-dim">All sets logged.</p><div className="mt-4 flex gap-2"><button type="button" className="btn flex-1" onClick={() => addSet(focus)}>Add a set</button><button type="button" className="btn btn-go flex-1" onClick={() => setChosen(null)}>Next exercise</button></div></div>
                  : <Logger key={item.sets.length} item={item} index={focus} onForm={() => setForm(item.ex)} onSwap={() => setSwapAt(focus)} />}
              </motion.div>
            </AnimatePresence>
          </Panel>
        )}
      </div>
      <div className="mt-7 lg:order-1 lg:mt-0">
        <Panel title="Goals" tone="quiet"><Goals session={session} focus={focus} onFocus={setChosen} onSet={(i, n) => setEdit({ item: i, set: n })} /></Panel>
        <div className="mt-4 flex items-center justify-between text-sm text-dim">
          <p>Block <span className="num">{blockIndex(plan, profile) + 1}</span>, week <span className="num">{weekInBlock(plan, profile)}</span> of 4</p>
          {done > 0 && !all && <button type="button" className="btn btn-bare -mr-3 text-dim" onClick={() => setEnding(true)}>End early</button>}
        </div>
      </div>
      <ExerciseSheet id={form} onClose={() => setForm(null)} />
      <SwapSheet item={swapAt} onClose={() => setSwapAt(null)} />
      <SetEditor at={edit} onClose={() => setEdit(null)} />
      <Sheet open={ending} onClose={() => setEnding(false)} title="End this quest early?">
        <p>Your {done} logged {done === 1 ? 'set counts' : 'sets count'}. Next time moves on to the following session.</p>
        <div className="mt-5 flex gap-2"><button type="button" className="btn flex-1" onClick={() => setEnding(false)}>Keep going</button><button type="button" className="btn btn-go flex-1" onClick={end}>End quest</button></div>
      </Sheet>
    </div>
  );
}

function NextUp() {
  const plan = useForge((s) => s.plan)!, profile = useForge((s) => s.profile)!;
  const day = useToday();
  const next = nextSession(plan, profile);
  const when = useMemo(() => { for (let i = 1; i < 8; i++) { const d = addDays(day, i); if (plan.trainDays.includes(weekday(d))) return d; } return addDays(day, 1); }, [day, plan.trainDays]);
  const newBlock = plan.done > 0 && plan.done % perBlock(profile) === 0;
  return (
    <Panel title="Next quest" tone="quiet">
      <div className="flex items-baseline justify-between gap-3"><h3 className="text-xl font-semibold">{next.name}</h3><p className="text-sm text-dim">{when === addDays(day, 1) ? 'Tomorrow' : pretty(when)}</p></div>
      {newBlock && <p className="mt-1 text-sm text-cyan">New block. Your exercises have rotated.</p>}
      <ul className="mt-3 space-y-1.5">{next.slots.map((s) => <li key={s.key} className="flex justify-between gap-3"><span>{getEx(s.ex).name}</span><span className="num shrink-0 text-dim">{s.sets} sets</span></li>)}</ul>
    </Panel>
  );
}

/** Level, XP and streak in one quiet line. */
function Status() {
  const lv = levelFor(useForge(totalXp)), streak = useForge((s) => s.streak?.count ?? 0);
  return (
    <a href="#/hunter" className="mb-5 flex min-h-11 items-center gap-3 border-b border-hair text-sm" aria-label={`Level ${lv.level}, ${rankName(lv.rank)}, streak ${streak}`}>
      <span className={cx('font-display font-bold', lv.rank >= 5 ? 'text-violet-lit' : 'text-cyan')}>Lv {lv.level}</span>
      <span className="text-dim">{rankName(lv.rank)}</span>
      <span className="flex-1"><Bar value={lv.into} max={lv.need} color={lv.rank >= 5 ? 'var(--color-violet)' : undefined} label="XP to next level" height={3} /></span>
      <span className={cx('flex items-center gap-1 font-semibold', streak ? 'text-ink' : 'text-dim')}><Icon name="flame" size={17} className={streak ? 'text-crimson' : ''} /><span className="num">{streak}</span></span>
    </a>
  );
}

export function QuestPage() {
  const s = useForge(), day = useToday();
  const openToday = s.openToday;
  useEffect(() => { openToday(); }, [day, openToday]);
  const state = todayState(s, day), scene = s.active?.id ?? state;
  useEffect(() => { scrollTo(0, 0); }, [scene]);
  const note = s.v4Note && <p className="sys sys-quiet mb-6 flex items-center justify-between gap-3 p-2 pl-4 text-sm">{s.v4Note}<button type="button" className="btn btn-bare px-3" aria-label="Dismiss" onClick={() => useForge.setState({ v4Note: null })}><Icon name="close" size={16} /></button></p>;
  const head = <><Status />{note}<PenaltyQuest /></>;
  if (s.active) return <>{head}<ActiveQuest key={s.active.id} session={s.active} /></>;
  const last = [...s.history].reverse().find((h) => h.kind === 'quest' && h.date === day);
  const sets = last?.items.flatMap((i) => i.sets) ?? [];
  const mins = last?.startedAt && last.finishedAt ? Math.max(1, Math.round((last.finishedAt - last.startedAt) / 60000)) : 0;
  return (
    <div className="mx-auto max-w-xl">
      {head}
      {state === 'cleared' && last ? (
        <Panel title="Quest cleared">
          <h1 className="text-4xl font-semibold">{last.name}</h1>
          <dl className="mt-5 grid grid-cols-3 gap-3">
            {([[String(sets.length), 'sets'], [Math.round(tonnage(sets)).toLocaleString(), 'kg moved'], [String(mins), 'minutes']] as const).map(([v, k]) => <div key={k}><dd className="num text-3xl font-semibold text-cyan">{v}</dd><dt className="text-sm text-dim">{k}</dt></div>)}
          </dl>
          {last.xp && (
            <dl className="mt-5 border-t border-hair pt-4 text-sm">
              {([['Sets', last.xp.sets], ['Weight moved', last.xp.tonnage], ['Quest', last.xp.quest], ['Records', last.xp.pr], ['Streak', last.xp.streak]] as const).filter(([, v]) => v > 0).map(([k, v]) => <div key={k} className="flex justify-between py-0.5"><dt className="text-dim">{k}</dt><dd className="num">+{v}</dd></div>)}
              <div className="mt-1 flex items-baseline justify-between border-t border-hair pt-2"><dt className="font-semibold">XP earned</dt><dd className="num text-2xl font-semibold text-cyan">+{last.xp.total}</dd></div>
            </dl>
          )}
          {!!last.prs?.length && <ul className="mt-4 space-y-1 border-l-2 border-crimson pl-3 text-sm">{last.prs.map((p) => <li key={p.ex}><span className="font-semibold text-crimson-lit">{getEx(p.ex).name}</span> {p.text}</li>)}</ul>}
          <p className="mt-5 text-dim">Recover well. Muscles you trained today need about two days.</p>
        </Panel>
      ) : (
        <Panel title="Recovery day">
          <h1 className="text-3xl font-semibold">No quest today</h1>
          <p className="mt-2 text-dim">Rest is part of the plan. Feeling fresh? Pull the next quest forward and your rotation keeps its order.</p>
        </Panel>
      )}
      <div className="mt-7"><NextUp /></div>
      <button type="button" className="btn mt-4 w-full" onClick={() => openToday(true)}>{state === 'cleared' ? 'Train again today' : 'Pull it forward'}</button>
    </div>
  );
}
