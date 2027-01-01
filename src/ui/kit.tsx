import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { buzz } from '../lib/feedback';
import { Icon } from './icons';

export type Tone = 'cyan' | 'violet' | 'crimson' | 'quiet';
const TONE: Record<Tone, string> = { cyan: '', violet: 'sys-violet', crimson: 'sys-crimson', quiet: 'sys-quiet' };
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Panel({ title, tone = 'cyan', children, className, action }: { title?: string; tone?: Tone; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={cx('sys p-4', TONE[tone], title && 'mt-3 pt-6', className)}>
      {title && <h2 className={cx('plate absolute -top-3.5 left-3', tone === 'crimson' && 'plate-crimson', tone === 'violet' && 'plate-violet')}>{title}</h2>}
      {action && <div className="absolute -top-3.5 right-3">{action}</div>}
      {children}
    </section>
  );
}

export function Bar({ value, max = 1, color = 'var(--color-cyan)', label, height = 8 }: { value: number; max?: number; color?: string; label: string; height?: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100} className="w-full overflow-hidden bg-white/8" style={{ height }}>
      <motion.div className="h-full origin-left" style={{ background: color, boxShadow: `0 0 12px ${color}` }} initial={{ scaleX: 0 }} animate={{ scaleX: pct }} transition={{ type: 'spring', stiffness: 90, damping: 16 }} />
    </div>
  );
}

/** Hold to repeat, tap the number to type it. */
export function Stepper({ label, unit, value, step, min = 0, max = 999, onChange, small }: { label: string; unit: string; value: number; step: number; min?: number; max?: number; onChange: (n: number) => void; small?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const live = useRef(value);
  live.current = value;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n * 100) / 100));
  const bump = (d: number) => { const n = clamp(live.current + d); if (n !== live.current) { live.current = n; onChange(n); buzz(6); } };
  const stop = () => clearTimeout(timer.current);
  const hold = (d: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    stop();
    bump(d);
    let wait = 380;
    const again = () => { bump(d); wait = Math.max(55, wait * 0.72); timer.current = setTimeout(again, wait); };
    timer.current = setTimeout(again, wait);
  };
  useEffect(() => stop, []);
  const commit = () => {
    const n = Number((draft ?? '').replace(',', '.'));
    if (draft !== null && draft.trim() !== '' && Number.isFinite(n)) onChange(clamp(n));
    setDraft(null);
  };
  const side = (d: number, name: 'minus' | 'plus') => (
    <button type="button" aria-label={`${d < 0 ? 'Less' : 'More'} ${label.toLowerCase()}`} className="btn min-h-13 flex-1 touch-none px-0 select-none"
      onPointerDown={hold(d)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bump(d); } }}>
      <Icon name={name} />
    </button>
  );
  return (
    <div role="group" aria-label={label} className="min-w-0 flex-1">
      <label className="relative flex h-16 items-baseline justify-center gap-1 overflow-hidden">
        <span className="sr-only">{label}, {unit}</span>
        <input className={cx('num w-full bg-transparent pt-2 text-center leading-none font-semibold outline-none focus:text-cyan', small ? 'text-3xl' : 'text-[2.6rem]')} inputMode="decimal" enterKeyHint="done"
          value={draft ?? String(value)} onFocus={(e) => { setDraft(String(value)); const t = e.currentTarget; requestAnimationFrame(() => t.select()); }}
          onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      </label>
      <p className="-mt-1 mb-2 text-center text-sm text-dim" aria-hidden="true">{unit}</p>
      <div className="flex gap-2">{side(-step, 'minus')}{side(step, 'plus')}</div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex border border-hair">
      {options.map(([v, name]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={cx('min-h-11 flex-1 px-2 text-sm font-semibold transition-colors', v === value ? 'bg-cyan/18 text-ink' : 'text-dim hover:text-ink')}>{name}</button>
      ))}
    </div>
  );
}

/** Bottom sheet on phones, centred window on larger screens. */
export function Sheet({ open, onClose, title, children, tone = 'cyan' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; tone?: Tone }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const shut = useRef(onClose);
  shut.current = onClose;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') shut.current(); };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      root?.removeAttribute('inert');
      document.body.style.overflow = '';
      before?.focus?.();
    };
  }, [open]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center lg:items-center">
          <motion.div className="absolute inset-0 bg-void/75" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id}
            className={cx('sys relative flex max-h-[88dvh] w-full max-w-xl flex-col bg-deep/95! outline-none', TONE[tone])}
            initial={{ y: '40%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '40%', opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}>
            <header className="flex items-center justify-between gap-3 border-b border-hair py-2 pr-2 pl-4">
              <h2 id={id} className="text-lg font-semibold">{title}</h2>
              <button type="button" className="btn btn-bare px-3" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
            </header>
            <div className="overflow-y-auto overscroll-contain p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-13 w-full items-center justify-between gap-4 text-left">
      <span><span className="font-semibold">{label}</span>{hint && <span className="block text-sm text-dim">{hint}</span>}</span>
      <span className={cx('relative h-7 w-13 shrink-0 border transition-colors', on ? 'border-cyan bg-cyan/25' : 'border-hair bg-white/5')}>
        <span className={cx('absolute top-1 size-4.5 transition-[left]', on ? 'left-7 bg-cyan' : 'left-1 bg-dim')} />
      </span>
    </button>
  );
}
