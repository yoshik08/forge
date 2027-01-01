import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import type { Muscle } from '../engine/types';
import { use3D } from '../lib/device';
import { useForge } from '../store/store';
import type { BodyProps } from '../three/BodyScene';
import { BodyMap } from './BodyMap';

const BodyScene = lazy(() => import('../three/BodyScene'));
/** If the 3D chunk or the GPU fails for any reason, the flat map takes over. */
class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? this.props.fallback : this.props.children; }
}
export function Physique({ picked, ...p }: Omit<BodyProps, 'build' | 'onFail'> & { picked: Muscle | null }) {
  const s = useForge((x) => x.settings), [failed, setFailed] = useState(false);
  const flat = <div className={p.className}><BodyMap view={p.face} className="mx-auto h-full" picked={picked} onPick={p.onPick} paint={(m) => ({ color: p.colors[m] })} /></div>;
  if (!use3D(s.view3d) || failed) return flat;
  return <Guard fallback={flat}><Suspense fallback={<div className={p.className} />}><BodyScene {...p} build={s.build} onFail={() => setFailed(true)} /></Suspense></Guard>;
}
