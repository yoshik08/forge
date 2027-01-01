import { useEffect, useRef } from 'react';
import { buzz, tone } from '../lib/feedback';
import { clock, useNow } from '../lib/hooks';
import { useForge } from '../store/store';
import { Icon } from './icons';

/** Sits above the dock after every set. Runs off a saved end time, so a reload or a locked phone cannot break it. */
export function RestTimer() {
  const rest = useForge((s) => s.rest), setRest = useForge((s) => s.setRest), nudge = useForge((s) => s.nudgeRest);
  const now = useNow(!!rest), left = rest ? Math.ceil((rest.until - now) / 1000) : 0, rang = useRef(0);
  useEffect(() => {
    if (!rest || rest.until > Date.now()) return;
    if (rang.current !== rest.until) {
      rang.current = rest.until;
      // Only signal a rest that ended while you were watching, not one that ended long ago.
      if (Date.now() - rest.until < 3000) { tone(); buzz([70, 60, 70]); }
    }
    const t = setTimeout(() => setRest(null), Math.max(0, rest.until + 4000 - Date.now()));
    return () => clearTimeout(t);
  }, [rest, now, setRest]);
  if (!rest) return null;
  const over = left <= 0;
  return (
    <aside aria-label="Rest" className="fixed inset-x-0 bottom-[calc(5.6rem+env(safe-area-inset-bottom))] z-30 mx-auto w-[91%] max-w-md overflow-hidden rounded-[20px] border border-line-2 bg-black lg:right-8 lg:bottom-8 lg:left-auto lg:mx-0 lg:w-96">
      <div role="timer" aria-label="Rest timer" className="flex items-center gap-1 py-2 pr-2 pl-4">
        <p className="min-w-0 flex-1"><span className="figure text-3xl">{over ? 'Go' : clock(left)}</span><span className={rest.pr ? 'block text-sm font-semibold text-good' : 'ml-2.5 text-sm text-dim'} aria-live="polite">{rest.pr ? `New PR: ${rest.pr}` : over ? 'Next set' : 'Rest'}</span></p>
        {!over && <button type="button" className="btn btn-bare num px-2.5 text-sm text-dim" onClick={() => nudge(-15)} aria-label="15 seconds less">−15</button>}
        {!over && <button type="button" className="btn btn-bare num px-2.5 text-sm text-dim" onClick={() => nudge(15)} aria-label="15 seconds more">+15</button>}
        <button type="button" className="btn btn-bare px-2.5" onClick={() => setRest(null)} aria-label={over ? 'Dismiss timer' : 'Skip rest'}><Icon name={over ? 'check' : 'close'} /></button>
      </div>
      <div className="h-0.5 bg-white transition-[width] duration-300 ease-linear" style={{ width: `${over ? 0 : Math.min(100, (left / rest.total) * 100)}%` }} />
    </aside>
  );
}
