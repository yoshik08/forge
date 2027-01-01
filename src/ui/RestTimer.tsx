import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { buzz, chime } from '../lib/feedback';
import { clock, useNow } from '../lib/hooks';
import { useForge } from '../store/store';
import { Icon } from './icons';

/** Floats above the navigation after every set. Runs off a saved end time, so a reload or a locked phone cannot break it. */
export function RestTimer() {
  const rest = useForge((s) => s.rest);
  const setRest = useForge((s) => s.setRest);
  const nudge = useForge((s) => s.nudgeRest);
  const now = useNow(!!rest);
  const left = rest ? Math.ceil((rest.until - now) / 1000) : 0;
  const rang = useRef(0);
  useEffect(() => {
    if (!rest || rest.until > Date.now()) return;
    if (rang.current !== rest.until) {
      rang.current = rest.until;
      // Only signal a rest that ended while you were watching, not one that ended long ago.
      if (Date.now() - rest.until < 3000) { chime('rest'); buzz([80, 60, 80]); }
    }
    const t = setTimeout(() => setRest(null), Math.max(0, rest.until + 4000 - Date.now()));
    return () => clearTimeout(t);
  }, [rest, now, setRest]);
  const over = left <= 0;
  return (
    <AnimatePresence>
      {rest && (
        <motion.div initial={{ y: 70, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 70, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md lg:right-6 lg:bottom-6 lg:left-auto lg:w-96">
          <div className="sys bg-deep/90! p-0" role="timer" aria-label="Rest timer">
            <div className="absolute inset-y-0 left-0 bg-cyan/18 transition-[width] duration-300 ease-linear" style={{ width: `${over ? 100 : (left / rest.total) * 100}%` }} />
            <div className="relative flex items-center gap-1 py-1.5 pr-1.5 pl-4">
              <p className="min-w-0 flex-1"><span className="num text-3xl font-semibold" aria-live="off">{over ? 'GO' : clock(left)}</span><span className="ml-2 text-sm text-dim">{over ? 'Next set' : 'Rest'}</span></p>
              {!over && <button type="button" className="btn btn-bare num px-2.5 text-sm" onClick={() => nudge(-15)} aria-label="15 seconds less">−15</button>}
              {!over && <button type="button" className="btn btn-bare num px-2.5 text-sm" onClick={() => nudge(15)} aria-label="15 seconds more">+15</button>}
              <button type="button" className="btn px-3" onClick={() => setRest(null)} aria-label={over ? 'Dismiss timer' : 'Skip rest'}><Icon name={over ? 'check' : 'close'} /></button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
