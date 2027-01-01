import { useMemo, useState } from 'react';
import { getEx } from '../engine/catalog';
import { monday, pretty, toDay } from '../engine/dates';
import { blockIndex, weeklyCredits, weeklyFloor, weekInBlock } from '../engine/plan';
import { records } from '../engine/records';
import { setsDone, tonnage } from '../engine/session';
import { DEFAULT_BODY_KG, fatigueLoad, lastTrained, muscleStrength, recoveryOf, setE1rm, type Recovery } from '../engine/strength';
import { MUSCLES, MUSCLE_NAME, type Muscle } from '../engine/types';
import { lastWeek } from '../engine/volume';
import { kgText, useNow, useToday } from '../lib/hooks';
import { useForge } from '../store/store';
import { Icon } from '../ui/icons';
import { Bar, Section, Segmented, Sheet, cx } from '../ui/kit';
import { Physique } from '../ui/Physique';
import { PrSheet } from '../ui/PrSheet';
import { setText } from '../ui/text';

/** Name, text colour, and the quieter tone used on the body. Ready muscles stay in shadow. */
const STATE: Record<Recovery, [name: string, text: string, body: string]> = { ready: ['Ready', '#d1d1d6', '#4b4b51'], recovering: ['Recovering', '#ffb23e', '#a8701c'], tired: ['Needs rest', '#ff6a60', '#c9352c'] };
const per = <T,>(f: (m: Muscle) => T) => Object.fromEntries(MUSCLES.map((m) => [m, f(m)])) as Record<Muscle, T>;
/** Dark to white as the week's planned sets fill up. */
const fill = (share: number) => { const n = Math.round(36 + 200 * Math.max(0, Math.min(1, share))); return `rgb(${n}, ${n}, ${n})`; };

export function ProgressPage() {
  const s = useForge(), { history, active, bests, body } = s, plan = s.plan!, profile = s.profile!, day = useToday(), now = useNow(true, 60_000);
  const all = useMemo(() => (active ? [...history, active] : history), [history, active]);
  const load = useMemo(() => fatigueLoad(all, now), [all, now]), done = useMemo(() => lastWeek(all, day), [all, day]);
  const strength = useMemo(() => muscleStrength(all, bests, day, body), [all, bests, day, body]), prs = useMemo(() => records(all, bests), [all, bests]);
  const block = plan.blocks.find((b) => b.index === blockIndex(plan, profile))!, planned = useMemo(() => weeklyCredits(block.sessions), [block]);
  const [view, setView] = useState<'recovery' | 'week'>('recovery'), [face, setFace] = useState<'front' | 'back'>('front');
  const [pick, setPick] = useState<Muscle | null>(null), [open, setOpen] = useState<string | null>(null), [pr, setPr] = useState<string | null>(null), [more, setMore] = useState(false);
  const colors = useMemo(() => per((m) => (pick && pick !== m ? '#1d1d20' : view === 'week' ? fill(planned[m] ? done[m] / planned[m] : 0) : STATE[recoveryOf(load[m])][2])), [pick, view, planned, done, load]);
  const week = history.filter((h) => h.kind === 'quest' && h.date >= monday(day)).length, log = history.filter((h) => setsDone(h) > 0).reverse();
  const shown = history.find((h) => h.id === open), last = pick ? lastTrained(all, pick) : null, top = pick ? prs.filter((r) => r.e.primary === pick && !r.typed).concat(prs.filter((r) => r.e.primary === pick && r.typed))[0] : null;
  const choose = (m: Muscle) => setPick(m === pick ? null : m);
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
      <div className="lg:sticky lg:top-10 lg:self-start">
        <header className="flex items-end justify-between gap-3"><h1 className="text-[2.1rem] lg:text-5xl">Progress</h1><p className="num pb-1 text-sm text-dim">{week} of {profile.days} this week</p></header>
        <div className="relative mt-4">
          <Physique className="h-[50dvh] max-h-[560px] min-h-88 w-full lg:h-[60dvh]" colors={colors} strength={strength} face={face} picked={pick} onPick={choose} />
          <button type="button" className="btn absolute right-0 bottom-2 min-h-11 bg-black text-sm" onClick={() => setFace(face === 'front' ? 'back' : 'front')}>{face === 'front' ? 'See back' : 'See front'}</button>
        </div>
        <Segmented label="Colour by" value={view} onChange={setView} options={[['recovery', 'Recovery'], ['week', 'Sets this week']]} />
        <div className="mt-4 min-h-24" aria-live="polite">
          {pick ? (
            <div>
              <div className="flex items-baseline justify-between gap-3"><h2 className="text-xl">{MUSCLE_NAME[pick]}{pick === 'midBack' ? ' (lats)' : ''}</h2><button type="button" className="btn btn-bare -mr-4 min-h-11 text-sm text-dim" onClick={() => setPick(null)}>Show all</button></div>
              <p className="text-ink-2"><span style={{ color: STATE[recoveryOf(load[pick])][1] }}>{STATE[recoveryOf(load[pick])][0]}.</span> <span className="num">{done[pick]}</span> of <span className="num">{planned[pick]}</span> sets in 7 days.{last && <> Last trained {last === day ? 'today' : pretty(last)}.</>}</p>
              {top && <p className="mt-1 text-sm text-dim">Best: {top.e.name}, <span className="num">{setText({ ex: top.e.id, kg: top.kg, reps: top.reps })}</span></p>}
              {planned[pick] < weeklyFloor(pick, profile) && <p className="mt-1 text-sm text-warn">Your equipment limits direct work here.</p>}
            </div>
          ) : view === 'recovery' ? (
            <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-dim">{(Object.keys(STATE) as Recovery[]).map((k) => <span key={k} className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: STATE[k][2] }} />{STATE[k][0]}</span>)}<span>Tap a muscle for more.</span></p>
          ) : <p className="text-sm text-dim">Brighter means closer to this week's planned sets. Tap a muscle for more.</p>}
        </div>
      </div>
      <div className="mt-8 space-y-12 lg:mt-0">
        <Section title="PRs" action={<button type="button" className="btn min-h-11 text-sm" onClick={() => setPr('')}><Icon name="plus" size={17} />Add a PR</button>}>
          {prs.length === 0 ? <p className="text-dim">Add the lifts you already know. Your starting weights will match them.</p> : (
            <ul>{prs.slice(0, more ? 200 : 6).map((r) => {
              const max = setE1rm(r.e, r, body.kg ?? DEFAULT_BODY_KG);
              return (
                <li key={r.e.id} className="row"><button type="button" className="flex min-h-15 w-full items-center justify-between gap-4 py-2 text-left" onClick={() => setPr(r.e.id)} aria-label={`${r.e.name}, ${setText({ ex: r.e.id, kg: r.kg, reps: r.reps })}. Edit`}>
                  <span className="min-w-0"><span className="block font-semibold">{r.e.name}</span><span className="block text-sm text-dim">{r.typed ? 'Added by you' : pretty(toDay(new Date(r.at)))}{max > 0 && r.e.compound && !r.e.bw && r.reps > 1 && <>, about <span className="num">{Math.round(max)}</span> kg for one</>}</span></span>
                  <span className="figure shrink-0 text-xl">{setText({ ex: r.e.id, kg: r.kg, reps: r.reps })}</span>
                </button></li>
              );
            })}</ul>
          )}
          {prs.length > 6 && <button type="button" className="btn btn-bare mt-1 -ml-4 text-sm text-dim" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${prs.length}`}</button>}
        </Section>
        <Section title="Sets this week">
          <ul>{MUSCLES.map((m) => (
            <li key={m}><button type="button" aria-pressed={pick === m} onClick={() => { choose(m); if (innerWidth < 1024) scrollTo({ top: 0, behavior: 'smooth' }); }} className="grid min-h-11 w-full grid-cols-[7.2rem_1fr_4rem] items-center gap-3 text-left text-sm">
              <span className={cx(pick === m ? 'font-semibold' : 'text-ink-2')}>{MUSCLE_NAME[m]}</span><Bar value={done[m]} max={planned[m] || 1} label={`${MUSCLE_NAME[m]} sets`} /><span className="num text-right text-dim">{done[m]}/{planned[m]}</span>
            </button></li>
          ))}</ul>
        </Section>
        <Section title="Your plan" action={<span className="num text-sm text-dim">Week {weekInBlock(plan, profile)} of 4</span>}>
          <ul>{block.sessions.map((x, i) => <li key={x.name} className="row py-3"><p className="flex justify-between font-semibold">{x.name}{i === plan.done % profile.days && <span className="text-sm font-normal text-dim">Next</span>}</p><p className="mt-0.5 text-sm text-dim">{x.slots.map((y) => getEx(y.ex).name).join(', ')}</p></li>)}</ul>
        </Section>
        <Section title="History">
          {log.length === 0 ? <p className="text-dim">Finished workouts show up here.</p> : <ul>{log.slice(0, 20).map((h) => (
            <li key={h.id} className="row"><button type="button" className="flex min-h-15 w-full items-center justify-between gap-3 text-left" onClick={() => setOpen(h.id)}>
              <span><span className="block font-semibold">{h.name}</span><span className="text-sm text-dim">{pretty(h.date)}</span></span>
              <span className="num text-right text-sm text-dim">{setsDone(h)} sets, {Math.round(tonnage(h.items.flatMap((i) => i.sets))).toLocaleString()} kg{!!h.prs?.length && <span className="block text-good">{h.prs.length} {h.prs.length === 1 ? 'PR' : 'PRs'}</span>}</span>
            </button></li>
          ))}</ul>}
        </Section>
      </div>
      <PrSheet at={pr} onClose={() => setPr(null)} />
      <Sheet open={!!shown} onClose={() => setOpen(null)} title={shown ? `${shown.name}, ${pretty(shown.date)}` : ''}>
        <ul>{shown?.items.filter((i) => i.sets.length).map((i) => { const p = shown.prs?.find((x) => x.ex === i.sets[0]!.ex); return <li key={i.key} className="row py-3"><p className="font-semibold">{getEx(i.sets[0]!.ex).name}</p><p className="num text-sm text-dim">{i.sets.map((x) => (x.kg > 0 ? `${kgText(x.kg)} × ${x.reps}` : x.reps)).join(', ')}</p>{p && <p className="text-sm text-good">PR: {p.text}</p>}</li>; })}</ul>
      </Sheet>
    </div>
  );
}
