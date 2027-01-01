import { useMemo, useRef, type PointerEvent } from 'react';

/** Drag sideways to turn a figure. Vertical swipes still scroll the page. */
export interface Spin {
  bind: { onPointerDown: (e: PointerEvent) => void; onPointerMove: (e: PointerEvent) => void; onPointerUp: () => void; onPointerCancel: () => void; style: { touchAction: 'pan-y'; cursor: 'grab' } };
  /** Advances the eased angle one frame and returns it in radians. */
  step: () => number;
  /** True while the eased angle is still catching up. */
  busy: () => boolean;
  to: (angle: number) => void;
  moved: () => boolean;
}
export function useSpin(start = 0, onChange?: () => void): Spin {
  const tell = useRef(onChange);
  tell.current = onChange;
  return useMemo(() => {
    let goal = start, now = start, last: number | null = null, travel = 0;
    const end = () => { last = null; };
    return {
      bind: {
        onPointerDown: (e) => { last = e.clientX; travel = 0; },
        onPointerMove: (e) => { if (last === null) return; goal += (e.clientX - last) * 0.0095; travel += Math.abs(e.clientX - last); last = e.clientX; tell.current?.(); },
        onPointerUp: end, onPointerCancel: end, style: { touchAction: 'pan-y', cursor: 'grab' },
      },
      step: () => { now += (goal - now) * 0.16; return now; },
      busy: () => Math.abs(goal - now) > 0.001,
      to: (a) => { const turns = Math.round((goal - a) / (Math.PI * 2)); goal = a + turns * Math.PI * 2; tell.current?.(); },
      moved: () => travel > 6,
    };
  }, [start]);
}
