import { useEffect, useRef } from 'react';
import { getEx } from '../engine/catalog';
import { pretty } from '../engine/dates';
import { PENALTY, penaltyMoves } from '../engine/gates';
import { buzz, chime } from '../lib/feedback';
import { clock, useNow, useToday } from '../lib/hooks';
import { useForge } from '../store/store';
import { Bar, Panel } from './kit';

/** Offered after one missed day. Ten minutes of body-weight work keeps the streak. */
export function PenaltyQuest() {
  const streak = useForge((s) => s.streak), at = useForge((s) => s.penaltyAt), start = useForge((s) => s.startPenalty), end = useForge((s) => s.endPenalty), skip = useForge((s) => s.skipPenalty);
  const day = useToday(), now = useNow(at !== null), moves = penaltyMoves(day);
  const step = PENALTY.work + PENALTY.rest, t = at === null ? 0 : Math.max(0, now - at) / 1000, done = at !== null && t >= PENALTY.total;
  const n = Math.min(PENALTY.moves * PENALTY.rounds - 1, Math.floor(t / step)), into = t - n * step, working = into < PENALTY.work;
  const beat = useRef('');
  useEffect(() => {
    if (at === null) return;
    const k = done ? 'done' : `${n}${working}`;
    if (beat.current && beat.current !== k) { chime(done ? 'clear' : working ? 'set' : 'rest'); buzz(working ? 60 : [40, 40, 40]); }
    beat.current = k;
  }, [at, n, working, done]);
  if (!streak?.pending && at === null) return null;
  const move = getEx(moves[n % PENALTY.moves]!), coming = getEx(moves[(n + 1) % PENALTY.moves]!);
  return (
    <div className="mb-8">
      <Panel title="Penalty Quest" tone="crimson">
        {at === null ? (
          <>
            <h2 className="text-2xl font-semibold">Save your {streak!.count}-quest streak</h2>
            <p className="mt-1 text-dim">You missed {pretty(streak!.pending!)}. Ten minutes, no equipment: {moves.map((m) => getEx(m).name.toLowerCase()).join(', ')}.</p>
            <div className="mt-4 flex gap-2"><button type="button" className="btn flex-1" onClick={skip}>Let it reset</button><button type="button" className="btn btn-red flex-[1.6] font-display text-lg" onClick={start}>Accept</button></div>
          </>
        ) : done ? (
          <>
            <h2 className="text-2xl font-semibold">Penalty cleared</h2>
            <p className="mt-1 text-dim">Your streak is safe.</p>
            <button type="button" className="btn btn-go mt-4 w-full text-lg" onClick={() => end(true)}>Keep my streak</button>
          </>
        ) : (
          <>
            <div className="flex items-end justify-between gap-3">
              <div><p className="text-sm font-semibold text-crimson-lit">{working ? 'Go' : 'Rest'}</p><h2 className="text-2xl font-semibold">{working ? move.name : `Next: ${coming.name}`}</h2></div>
              <p className="num text-5xl font-semibold" role="timer">{clock(Math.ceil((working ? PENALTY.work : step) - into))}</p>
            </div>
            <p className="mt-2 min-h-12 text-dim">{(working ? move : coming).cues.slice(0, 2).join('. ')}.{(working ? move : coming).uni ? ' Switch sides halfway.' : ''}</p>
            <div className="mt-3"><Bar value={t} max={PENALTY.total} color="var(--color-crimson)" label="Penalty Quest progress" height={6} /></div>
            <div className="mt-2 flex items-center justify-between text-sm text-dim"><span>Move <span className="num">{n + 1}</span> of {PENALTY.moves * PENALTY.rounds}</span><button type="button" className="btn btn-bare -mr-3 text-sm text-dim" onClick={() => end(false)}>Stop</button></div>
          </>
        )}
      </Panel>
    </div>
  );
}
