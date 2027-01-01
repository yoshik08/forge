import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { buzz } from '../lib/feedback';
import { Icon } from './icons';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/** A titled block on plain black. No box: the heading and the space do the work. */
export function Section({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      {title && <div className="mb-3 flex min-h-11 items-center justify-between gap-3"><h2 className="text-xl">{title}</h2>{action}</div>}
      {children}
    </section>
  );
}

export function Bar({ value, max = 1, color = '#fff', label, height = 4 }: { value: number; max?: number; color?: string; label: string; height?: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <span role="progressbar" aria-label={label} aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100} className="block w-full overflow-hidden rounded-full bg-white/14" style={{ height }}>
      <span className="block h-full rounded-full transition-[width] duration-300 ease-out" style={{ background: color, width: `${pct * 100}%` }} />
    </span>
  );
}

/** Hold to repeat, tap the number to type it. */
export function Stepper({ label, unit, value, step, min = 0, max = 999, onChange, size = 'md' }: { label: string; unit: string; value: number; step: number; min?: number; max?: number; onChange: (n: number) => void; size?: 'sm' | 'md' | 'lg' }) {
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
    <button type="button" aria-label={`${d < 0 ? 'Less' : 'More'} ${label.toLowerCase()}`} className="btn min-h-12 flex-1 touch-none px-0 select-none"
      onPointerDown={hold(d)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bump(d); } }}>
      <Icon name={name} />
    </button>
  );
  const shown = draft ?? String(value);
  const text = size === 'lg' ? (shown.length > 4 ? 'text-[2.9rem]' : 'text-[3.7rem]') : size === 'sm' ? 'text-3xl' : 'text-[2.6rem]';
  return (
    <div role="group" aria-label={label} className="min-w-0 flex-1">
      <label className="block">
        <span className="sr-only">{label}, {unit}</span>
        <input className={cx('figure block w-full bg-transparent text-center outline-none focus:underline focus:decoration-2 focus:underline-offset-8', text, size === 'lg' ? 'h-18' : 'h-13')} inputMode="decimal" enterKeyHint="done"
          value={shown} onFocus={(e) => { setDraft(String(value)); const t = e.currentTarget; requestAnimationFrame(() => t.select()); }}
          onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      </label>
      <p className="mb-3 text-center text-sm text-dim" aria-hidden="true">{unit}</p>
      <div className="flex gap-2">{side(-step, 'minus')}{side(step, 'plus')}</div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full p-1 shadow-[inset_0_0_0_1px_var(--color-line)]">
      {options.map(([v, name]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={cx('min-h-10 flex-1 rounded-full px-3 text-sm font-semibold whitespace-nowrap transition-colors', v === value ? 'bg-white text-black' : 'text-dim hover:text-ink')}>{name}</button>
      ))}
    </div>
  );
}

/** Bottom sheet on phones, centred on larger screens. The native dialog handles focus, Escape and the page behind. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = box.current;
    if (!open || !d) return;
    d.showModal();
    document.documentElement.style.overflow = 'hidden';
    return () => { d.close(); document.documentElement.style.overflow = ''; };
  }, [open]);
  return createPortal(
    <dialog ref={box} className="sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {open && (
        <>
          <header className="flex items-center justify-between gap-3 py-2.5 pr-2.5 pl-5">
            <h2 id={id} className="text-xl" tabIndex={-1} autoFocus style={{ outline: 'none' }}>{title}</h2>
            <button type="button" className="btn btn-bare px-3 text-dim" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
          </header>
          <div className="overflow-y-auto overscroll-contain px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</div>
        </>
      )}
    </dialog>,
    document.body,
  );
}

export function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="row flex min-h-15 w-full items-center justify-between gap-4 py-2 text-left">
      <span><span className="font-semibold">{label}</span>{hint && <span className="block text-sm text-dim">{hint}</span>}</span>
      <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', on ? 'bg-white' : 'bg-white/18')}><span className={cx('absolute top-1 size-5 rounded-full transition-[left]', on ? 'left-6 bg-black' : 'left-1 bg-white')} /></span>
    </button>
  );
}
