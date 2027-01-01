import { useMemo, useState } from 'react';
import { getEx } from '../engine/catalog';
import { pretty } from '../engine/dates';
import { blockIndex, weeklyCredits, weeklyFloor, weekInBlock } from '../engine/plan';
import { HUNTER_RANK_AT, hunterStats, levelFor, newStreak, STAT_INFO, type Stats } from '../engine/progress';
import { fatigueLoad, fatigueState, muscleScores, rankName, RANKS, type Fatigue } from '../engine/ranks';
import { setsDone, tonnage } from '../engine/session';
import { MUSCLES, MUSCLE_NAME, type Muscle } from '../engine/types';
import { lastWeek } from '../engine/volume';
import { kgText, useNow, useToday } from '../lib/hooks';
import { nutritionShare, totalXp, useForge } from '../store/store';
import { RANK_COLORS } from '../three/looks';
import { Avatar } from '../ui/Avatar';
import { Bar, Panel, Segmented, Sheet, cx } from '../ui/kit';

const STATE_TEXT: Record<Fatigue, string> = { fresh: 'Fresh', recovering: 'Recovering', fatigued: 'Fatigued' };
const STATE_COLOR: Record<Fatigue, string> = { fresh: 'text-cyan', recovering: 'text-dim', fatigued: 'text-crimson-lit' };
export const RankBadge = ({ rank, className }: { rank: number; className?: string }) => (
  <span className={cx('num inline-grid h-7 min-w-7 place-items-center border px-1.5 text-sm font-bold', className)} style={{ borderColor: RANK_COLORS[rank], color: RANK_COLORS[rank] }}>{['E', 'D', 'C', 'B', 'A', 'S', 'N', 'M'][rank]}</span>
);

export function HunterPage() {
  const history = useForge((s) => s.history), active = useForge((s) => s.active), plan = useForge((s) => s.plan)!, profile = useForge((s) => s.profile)!, body = useForge((s) => s.body);
  const aura = useForge((s) => s.aura), title = useForge((s) => s.title), streak = useForge((s) => s.streak), xp = useForge(totalXp);
  const day = useToday(), now = useNow(true, 60_000);
  const all = useMemo(() => (active ? [...history, active] : history), [history, active]);
  const scores = useMemo(() => muscleScores(all, day, body), [all, day, body]);
  const load = useMemo(() => fatigueLoad(all, now), [all, now]);
  const done = useMemo(() => lastWeek(all, day), [all, day]);
  const block = plan.blocks.find((b) => b.index === blockIndex(plan, profile))!;
  const planned = useMemo(() => weeklyCredits(block.sessions), [block]);
  const [mode, setMode] = useState<'hunter' | 'anatomy'>('hunter'), [face, setFace] = useState<'front' | 'back'>('front');
  const [pick, setPick] = useState<Muscle | null>(null), [openSession, setOpen] = useState<string | null>(null);
  const muscleRank = useMemo(() => Object.fromEntries(MUSCLES.map((m) => [m, scores[m].rank])) as Record<Muscle, number>, [scores]);
  const fatigue = useMemo(() => Object.fromEntries(MUSCLES.map((m) => [m, fatigueState(load[m])])) as Record<Muscle, Fatigue>, [load]);
  const lv = levelFor(xp), overall = lv.rank, nextRank = HUNTER_RANK_AT[overall + 1];
  const stats = useMemo(() => hunterStats({ scores, history, plan, streak: streak ?? newStreak(day), today: day, nutrition: nutritionShare(useForge.getState(), day), body }), [scores, history, plan, streak, day, body]);
  const recent = [...history].reverse().slice(0, 12), shown = history.find((h) => h.id === openSession);
  const choose = (m: Muscle) => { setPick(m === pick ? null : m); setMode('anatomy'); };
  const sel = pick ? scores[pick] : null;
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section className="lg:sticky lg:top-8 lg:self-start">
        <div className="relative">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between">
            <div><p className="text-sm font-semibold text-dim">{title ?? 'Hunter rank'}</p><h1 className="text-4xl leading-none font-semibold" style={{ color: overall >= 5 ? 'var(--color-violet-lit)' : undefined }}>{rankName(overall)}</h1></div>
            <div className="pointer-events-auto w-36"><Segmented label="Side" value={face} onChange={setFace} options={[['front', 'Front'], ['back', 'Back']]} /></div>
          </div>
          <Avatar className="h-[56dvh] max-h-[620px] min-h-96 w-full lg:h-[68dvh]" mode={mode} rank={overall} muscleRank={muscleRank} fatigue={fatigue} aura={aura} face={face} picked={pick} onPick={choose} />
        </div>
        <Segmented label="View" value={mode} onChange={(m) => { setMode(m); if (m === 'hunter') setPick(null); }} options={[['hunter', 'Hunter'], ['anatomy', 'Anatomy and ranks']]} />
        {mode === 'anatomy' && (
          <div className="mt-3">
            {pick && sel ? (
              <Panel tone={sel.rank >= 5 ? 'violet' : 'cyan'}>
                <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">{MUSCLE_NAME[pick]}</h2><p className={cx('text-sm font-semibold', STATE_COLOR[fatigue[pick]])}>{STATE_TEXT[fatigue[pick]]}</p></div>
                <p className="mt-1 text-dim">{rankName(sel.rank)}, <span className="num">{sel.score}</span> points.{sel.rank < RANKS.length - 1 && <> <span className="num">{sel.toNext}</span> to {rankName(sel.rank + 1)}.</>}</p>
                <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-3 text-sm">
                  {([['Strength', sel.strength], ['Weekly volume', sel.volume], ['Overload', sel.trend], ['Consistency', sel.consistency]] as const).map(([k, v]) => <div key={k}><p className="mb-1 flex justify-between"><span className="text-dim">{k}</span><span className="num">{Math.round(v * 100)}</span></p><Bar value={v} label={k} height={4} /></div>)}
                </div>
              </Panel>
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-dim">
                <span className="flex items-center gap-1">{RANK_COLORS.map((c) => <span key={c} className="h-3 w-4" style={{ background: c }} />)}<span className="ml-1">E to Monarch</span></span>
                <span className="flex items-center gap-1.5"><span className="h-3 w-4 bg-[#e62a58]" />Fatigued</span><span>Dim: recovering</span><span>Tap a muscle for details.</span>
              </div>
            )}
          </div>
        )}
      </section>
      <div className="space-y-8">
        <Panel title={`Level ${lv.level}`} tone={overall >= 5 ? 'violet' : 'cyan'}>
          <div className="flex justify-between text-sm"><span className="num"><span className="text-ink">{lv.into.toLocaleString()}</span><span className="text-dim">/{lv.need.toLocaleString()} XP</span></span>{nextRank && <span className="text-dim">{rankName(overall + 1)} at level <span className="num">{nextRank}</span></span>}</div>
          <div className="mt-2"><Bar value={lv.into} max={lv.need} color={overall >= 5 ? 'var(--color-violet)' : undefined} label="Progress to next level" /></div>
          <ul className="mt-5 space-y-3">
            {(Object.keys(STAT_INFO) as (keyof Stats)[]).map((k) => (
              <li key={k} className="grid grid-cols-[3.2rem_1fr_2rem] items-center gap-x-3">
                <span className="font-display font-bold">{k}</span>
                <Bar value={stats[k]} max={100} label={k} height={10} />
                <span className="num text-right font-semibold">{stats[k]}</span>
                <span className="col-span-2 col-start-2 mt-0.5 text-xs text-dim">{STAT_INFO[k]}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Muscles" tone="quiet">
          <p className="mb-3 text-sm text-dim">Sets in the last 7 days against this block's plan. Helpers count half.</p>
          <ul className="space-y-1">
            {MUSCLES.map((m) => (
              <li key={m}>
                <button type="button" aria-pressed={pick === m} onClick={() => { choose(m); if (innerWidth < 1024) scrollTo({ top: 0, behavior: 'smooth' }); }} className={cx('flex min-h-12 w-full items-center gap-3 px-1 text-left', pick === m && 'bg-cyan/10')}>
                  <RankBadge rank={scores[m].rank} />
                  <span className="min-w-0 flex-1">
                    <span className="mb-1 flex justify-between text-sm"><span className="font-semibold">{MUSCLE_NAME[m]}{m === 'midBack' && <span className="font-normal text-dim"> (lats)</span>}</span><span className="num text-dim"><span className="text-ink">{done[m]}</span>/{planned[m]}</span></span>
                    <Bar value={done[m]} max={planned[m] || 1} label={`${MUSCLE_NAME[m]} weekly sets`} height={4} />
                    {planned[m] < weeklyFloor(m, profile) && <span className="mt-1 block text-xs text-crimson-lit">Your equipment limits direct work here.</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={`Block ${block.index + 1}`} tone="quiet">
          <p className="text-sm text-dim">Week <span className="num">{weekInBlock(plan, profile)}</span> of 4. Exercises rotate when the block ends.</p>
          <div className="mt-3 space-y-4">
            {block.sessions.map((s, i) => {
              const at = plan.done % profile.days;
              return (
                <div key={s.name}>
                  <h3 className="flex items-center justify-between font-semibold">{s.name}<span className="text-sm font-normal text-dim">{i < at ? 'Done this week' : i === at ? 'Up next' : ''}</span></h3>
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
                    <span className="num text-right text-sm text-dim">{h.kind === 'penalty' ? '10 min' : `${setsDone(h)} sets, ${Math.round(tonnage(h.items.flatMap((i) => i.sets))).toLocaleString()} kg`}<br /><span className="text-cyan">+{h.xp?.total ?? 0} XP</span>{!!h.prs?.length && <span className="text-crimson-lit"> {h.prs.length} PR</span>}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Sheet open={!!openSession} onClose={() => setOpen(null)} title={shown ? `${shown.name}, ${pretty(shown.date)}` : 'Quest'}>
        {!!shown?.prs?.length && <ul className="mb-4 space-y-1 border-l-2 border-crimson pl-3 text-sm">{shown.prs.map((p) => <li key={p.ex}><span className="font-semibold text-crimson-lit">{getEx(p.ex).name}</span> {p.text}</li>)}</ul>}
        <ul className="space-y-3">
          {shown?.items.filter((i) => i.sets.length).map((i) => <li key={i.key}><h3 className="font-semibold">{getEx(i.sets[0]!.ex).name}</h3><p className="num text-sm text-dim">{i.sets.map((s) => (s.kg > 0 ? `${kgText(s.kg)}×${s.reps}` : s.reps)).join('  ')}</p></li>)}
        </ul>
      </Sheet>
    </div>
  );
}
