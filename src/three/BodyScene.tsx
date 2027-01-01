import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import type { Group } from 'three';
import { MUSCLES, type Muscle } from '../engine/types';
import { muscleAt, useFigure } from './Body';
import { idle } from './lifts';
import { loadAvatar, type AvatarData } from './loadAvatar';
import { useSpin, type Spin } from './spin';

export interface BodyProps {
  build: 'male' | 'female';
  colors: Record<Muscle, string>;
  /** 0..1 per muscle. Real strength, shown as size. */
  strength: Record<Muscle, number>;
  face: 'front' | 'back';
  onPick: (m: Muscle) => void;
  onFail?: () => void;
  className?: string;
}

function Model({ data, spin, wake, colors, strength, onPick }: BodyProps & { data: AvatarData; spin: Spin; wake: { current: () => void } }) {
  const { figure, meshes } = useFigure(data), turn = useRef<Group>(null), invalidate = useThree((s) => s.invalidate);
  useEffect(() => { wake.current = () => invalidate(); }, [wake, invalidate]);
  useEffect(() => { idle(figure.rig, 0, 0.3); figure.pose(); invalidate(); }, [figure, invalidate]);
  useEffect(() => {
    MUSCLES.forEach((m, i) => { figure.body.uColor.value[i]!.set(colors[m]); figure.body.uGrow.value[i] = 0.22 + 0.85 * strength[m]; });
    invalidate();
  }, [figure, colors, strength, invalidate]);
  // Nothing moves on its own, so frames are only drawn while the figure turns.
  useFrame(() => { if (turn.current) turn.current.rotation.y = spin.step(); if (spin.busy()) invalidate(); });
  const click = (e: ThreeEvent<MouseEvent>) => { if (spin.moved()) return; const m = muscleAt(e); if (m) { e.stopPropagation(); onPick(m); } };
  return <group ref={turn}><primitive object={meshes.body} onClick={click} /><primitive object={meshes.eyes} /></group>;
}

export default function BodyScene(props: BodyProps) {
  const [data, setData] = useState<AvatarData | null>(null);
  const wake = useRef<() => void>(() => {}), spin = useSpin(0.3, () => wake.current());
  const { build, face, onFail } = props;
  useEffect(() => { let on = true; loadAvatar(build).then((d) => on && setData(d), () => on && onFail?.()); return () => { on = false; }; }, [build, onFail]);
  useEffect(() => { spin.to(face === 'back' ? Math.PI + 0.3 : 0.3); }, [face, spin]);
  return (
    <div className={props.className} {...spin.bind} role="img" aria-label="Your body, coloured by muscle. Drag to turn.">
      {data && (
        <Canvas flat dpr={[1, 2]} frameloop="demand" camera={{ fov: 24, near: 0.1, far: 20, position: [0, 1.0, 4.9] }} onCreated={({ camera }) => camera.lookAt(0, 0.93, 0)} gl={{ antialias: true, alpha: true }}>
          <Model {...props} data={data} spin={spin} wake={wake} />
        </Canvas>
      )}
    </div>
  );
}
