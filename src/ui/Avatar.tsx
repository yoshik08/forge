import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import type { Muscle } from '../engine/types';
import { use3D, useReducedMotion } from '../lib/device';
import { useForge } from '../store/store';
import { RANK_COLORS } from '../three/looks';
import type { AvatarProps } from '../three/AvatarScene';
import { BodyMap } from './BodyMap';

const AvatarScene = lazy(() => import('../three/AvatarScene'));

/** If the 3D chunk or the GPU fails for any reason, the 2D map takes over. */
class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? this.props.fallback : this.props.children; }
}

export const muscleLook = (rank: number, state: 'fresh' | 'recovering' | 'fatigued') =>
  ({ color: state === 'fatigued' ? '#e62a58' : state === 'recovering' ? `color-mix(in srgb, ${RANK_COLORS[rank]!} 45%, #16202e)` : RANK_COLORS[rank]!, glow: state === 'fresh' && rank >= 3 });

export function Avatar(props: Omit<AvatarProps, 'build' | 'still' | 'onSlow' | 'onFail'>) {
  const settings = useForge((s) => s.settings);
  const reduced = useReducedMotion();
  const wants = use3D(settings.view3d);
  const [off, setOff] = useState<'slow' | 'failed' | null>(null);
  const flat = (
    <div className={`${props.className ?? ''} flex flex-col items-center justify-center gap-2`}>
      <div className="flex min-h-0 w-full flex-1 justify-center gap-4">
        {(['front', 'back'] as const).map((v) => (
          <BodyMap key={v} view={v} className="h-full max-w-[48%]" picked={props.picked} onPick={props.onPick} paint={(m: Muscle) => muscleLook(props.muscleRank[m], props.fatigue[m])} />
        ))}
      </div>
      {off && <p className="text-sm text-dim">{off === 'slow' ? '3D was running slowly, so this is the light view.' : 'The 3D view could not load.'} <button type="button" className="min-h-11 font-semibold text-cyan" onClick={() => setOff(null)}>Try 3D again</button></p>}
    </div>
  );
  if (!wants || off) return flat;
  return (
    <Guard fallback={flat}>
      <Suspense fallback={<div className={props.className} />}>
        <AvatarScene {...props} build={settings.build} still={reduced} onSlow={settings.view3d === 'auto' ? () => setOff('slow') : undefined} onFail={() => setOff('failed')} />
      </Suspense>
    </Guard>
  );
}
