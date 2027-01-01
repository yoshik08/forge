import { useMemo, type PointerEvent } from 'react';

/** Drag sideways to turn a figure. Vertical swipes still scroll the page. */
export interface Spin {
  bind: { onPointerDown: (e: PointerEvent) => void; onPointerMove: (e: PointerEvent) => void; onPointerUp: () => void; onPointerCancel: () => void; style: { touchAction: 'pan-y'; cursor: 'grab' } };
  /** Advances the eased angle one frame and returns it in radians. */
  step: () => number;
  to: (angle: number) => void;
  moved: () => boolean;
}
export function useSpin(start = 0): Spin {
  return useMemo(() => {
    let goal = start, now = start, last: number | null = null, travel = 0;
    const end = () => { last = null; };
    return {
      bind: {
        onPointerDown: (e) => { last = e.clientX; travel = 0; },
        onPointerMove: (e) => { if (last === null) return; goal += (e.clientX - last) * 0.0095; travel += Math.abs(e.clientX - last); last = e.clientX; },
        onPointerUp: end, onPointerCancel: end, style: { touchAction: 'pan-y', cursor: 'grab' },
      },
      step: () => { now += (goal - now) * 0.14; return now; },
      to: (a) => { const turns = Math.round((goal - a) / (Math.PI * 2)); goal = a + turns * Math.PI * 2; },
      moved: () => travel > 6,
    };
  }, [start]);
}
