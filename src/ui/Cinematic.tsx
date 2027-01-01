import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { getEx } from '../engine/catalog';
import { buzz, chime } from '../lib/feedback';
import { useReducedMotion } from '../lib/device';
import { useNotices, type Notice } from '../store/notices';
import { Icon } from './icons';
import { cx } from './kit';

const GLOW = { cyan: '#00e5ff', violet: '#7c3aed', crimson: '#ff2a5f' } as const;

function Scene({ n, onDone }: { n: Notice; onDone: () => void }) {
  const btn = useRef<HTMLButtonElement>(null);
  const still = useReducedMotion();
  const color = GLOW[n.tone];
  useEffect(() => {
    chime(n.tone === 'crimson' ? 'pr' : 'level');
    buzz([40, 50, 40, 50, 140]);
    const before = document.activeElement as HTMLElement | null, root = document.getElementById('root');
    root?.setAttribute('inert', '');
    btn.current?.focus();
    const t = setTimeout(onDone, 9000);
    return () => { clearTimeout(t); root?.removeAttribute('inert'); before?.focus?.(); };
  }, [n, onDone]);
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-void/88 px-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
      onClick={onDone} onKeyDown={(e) => { if (e.key === 'Escape') onDone(); }}>
      {!still && (
        <>
          <motion.div aria-hidden className="absolute left-1/2 h-[200vmax] w-[200vmax] -translate-x-1/2" style={{ background: `repeating-conic-gradient(from 0deg, ${color}2e 0deg 2deg, transparent 2deg 13deg)`, maskImage: 'radial-gradient(circle, #000 4%, transparent 46%)' }} initial={{ rotate: 0, scale: 0.4, opacity: 0 }} animate={{ rotate: 26, scale: 1, opacity: 1 }} transition={{ rotate: { duration: 9, ease: 'linear' }, scale: { duration: 0.7, ease: [0.16, 1, 0.3, 1] }, opacity: { duration: 0.3 } }} />
          <motion.div aria-hidden className="absolute inset-x-0 h-px" style={{ background: color, boxShadow: `0 0 34px 5px ${color}` }} initial={{ scaleX: 0, opacity: 1 }} animate={{ scaleX: 1, opacity: 0 }} transition={{ duration: 0.75, ease: 'easeOut' }} />
        </>
      )}
      <motion.div role="alertdialog" aria-labelledby="cine-title" aria-describedby="cine-big" className={cx('sys relative w-full max-w-md bg-deep/90! px-5 pt-10 pb-5 text-center', n.tone !== 'cyan' && `sys-${n.tone}`)}
        initial={{ scaleY: still ? 1 : 0.02, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.08 }}>
        <p id="cine-title" className={cx('plate absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap', n.tone !== 'cyan' && `plate-${n.tone}`)}>[SYSTEM NOTIFICATION: {n.title}]</p>
        <motion.p id="cine-big" className="font-display text-5xl leading-tight font-bold sm:text-6xl" style={{ textShadow: `0 0 42px ${color}` }} initial={{ scale: still ? 1 : 1.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18, delay: 0.24 }}>{n.big}</motion.p>
        {n.sub && <p className="mt-1 text-dim">{n.sub}</p>}
        {n.lines.length > 0 && (
          <ul className="mt-6 space-y-2 text-left">
            {n.lines.map((l, i) => (
              <motion.li key={l.text} className={cx('flex items-baseline justify-between gap-4 border-b border-hair pb-2 text-sm', l.tone === 'crimson' && 'text-crimson-lit')} initial={{ x: still ? 0 : -18, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.42 + i * 0.07 }}>
                <span className="font-semibold">{l.text}</span>{l.value && <span className="text-right">{l.value}</span>}
              </motion.li>
            ))}
          </ul>
        )}
        <button ref={btn} type="button" className="btn btn-go mt-6 w-full" onClick={onDone}>Continue</button>
      </motion.div>
    </motion.div>
  );
}

/** Full-screen moments and the crimson PR banner. Everything can be skipped with one tap. */
export function Cinematic() {
  const first = useNotices((s) => s.queue[0]), next = useNotices((s) => s.next), pr = useNotices((s) => s.pr), clearPr = useNotices((s) => s.clearPr);
  useEffect(() => {
    if (!pr) return;
    chime('pr');
    buzz([20, 30, 60]);
    const t = setTimeout(clearPr, 3200);
    return () => clearTimeout(t);
  }, [pr, clearPr]);
  return createPortal(
    <>
      <AnimatePresence>{first && <Scene key={first.title + first.big} n={first} onDone={next} />}</AnimatePresence>
      <div role="status" className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-40 flex justify-center px-3">
        <AnimatePresence>
          {pr && (
            <motion.button key={pr.at} type="button" onClick={clearPr} className="sys sys-crimson pointer-events-auto flex max-w-md items-center gap-3 bg-[#16060d]/95! px-4 py-2.5 text-left" initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -60, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
              <Icon name="flame" className="shrink-0 text-crimson" size={26} />
              <span><span className="block font-display font-bold text-crimson-lit">{pr.kind === 'weight' ? 'Weight PR' : 'Rep PR'}: {getEx(pr.ex).name}</span><span className="text-sm">{pr.text}</span></span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </>,
    document.body,
  );
}
