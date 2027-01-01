import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Group, MathUtils, type Mesh, Object3D, Vector3 } from 'three';
import { MUSCLES, type Exercise } from '../engine/types';
import { useFigure } from './Body';
import { LIFTS, type Held, type Lift, type LiftId, type Load } from './lifts';
import { loadAvatar, type AvatarData } from './loadAvatar';
import { useSpin, type Spin } from './spin';

const STEEL = '#8fa6b8', DARK = '#1a2635', PLATE = '#0f1722';
const metal = (color: string, glow = 0) => <meshStandardMaterial color={color} metalness={0.55} roughness={0.42} emissive="#00e5ff" emissiveIntensity={glow} />;

function Cyl({ r, h, color, pos, rot, glow }: { r: number; h: number; color: string; pos?: [number, number, number]; rot?: [number, number, number]; glow?: number }) {
  return <mesh position={pos} rotation={rot}><cylinderGeometry args={[r, r, h, 24]} />{metal(color, glow)}</mesh>;
}
const ALONG_X: [number, number, number] = [0, 0, Math.PI / 2];
function Barbell() {
  return (
    <group>
      <Cyl r={0.014} h={1.5} color={STEEL} rot={ALONG_X} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Cyl r={0.025} h={0.3} color={STEEL} rot={ALONG_X} pos={[0.82 * s, 0, 0]} />
          <Cyl r={0.225} h={0.045} color={PLATE} rot={ALONG_X} pos={[0.72 * s, 0, 0]} />
          <mesh position={[0.745 * s, 0, 0]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.2, 0.006, 8, 48]} />{metal('#00e5ff', 0.8)}</mesh>
        </group>
      ))}
    </group>
  );
}
function Dumbbell() {
  return <group><Cyl r={0.014} h={0.2} color={STEEL} rot={ALONG_X} />{[-1, 1].map((s) => <group key={s}><Cyl r={0.062} h={0.075} color={PLATE} rot={ALONG_X} pos={[0.115 * s, 0, 0]} /><Cyl r={0.063} h={0.006} color="#15485a" glow={0.12} rot={ALONG_X} pos={[0.155 * s, 0, 0]} /></group>)}</group>;
}
const Box = ({ size, pos, color = DARK, rot }: { size: [number, number, number]; pos: [number, number, number]; color?: string; rot?: [number, number, number] }) => <mesh position={pos} rotation={rot}><boxGeometry args={size} />{metal(color)}</mesh>;
function Stage({ kind }: { kind: Lift['stage'] }) {
  if (kind === 'bench') return <group><Box size={[0.3, 0.07, 1.25]} pos={[0, 0.425, -0.36]} /><Box size={[0.05, 0.4, 0.05]} pos={[0, 0.2, 0.1]} color={STEEL} /><Box size={[0.05, 0.4, 0.05]} pos={[0, 0.2, -0.85]} color={STEEL} /><Box size={[0.5, 0.03, 0.06]} pos={[0, 0.015, 0.1]} color={STEEL} /><Box size={[0.5, 0.03, 0.06]} pos={[0, 0.015, -0.85]} color={STEEL} /></group>;
  if (kind === 'pullup') return <group><Cyl r={0.017} h={1.5} color={STEEL} rot={ALONG_X} pos={[0, 2.42, 0.13]} />{[-1, 1].map((s) => <Box key={s} size={[0.05, 2.44, 0.05]} pos={[0.76 * s, 1.22, 0.13]} color={DARK} />)}</group>;
  if (kind === 'cable') return <group><Box size={[0.1, 2.2, 0.1]} pos={[0, 1.1, 0.95]} /><Box size={[0.07, 0.07, 0.5]} pos={[0, 2.18, 0.7]} /><Cyl r={0.05} h={0.03} color={STEEL} rot={ALONG_X} pos={[0, 2.11, 0.48]} /><Box size={[0.34, 0.6, 0.16]} pos={[0, 0.3, 0.95]} color={PLATE} /></group>;
  return null;
}

const smooth = (x: number) => x * x * (3 - 2 * x);
/** Position in the rep, 0 = top and 1 = bottom, following the exercise's tempo. */
export function repAt(seconds: number, tempo: string): number {
  const [down = 2, low = 0, up = 1, high = 0] = tempo.split('-').map(Number);
  const d = Math.max(0.6, down), b = Math.max(0.15, low), u = Math.max(0.7, up), h = Math.max(0.35, high);
  let t = seconds % (d + b + u + h);
  if (t < d) return smooth(t / d);
  t -= d;
  if (t < b) return 1;
  t -= b;
  return t < u ? 1 - smooth(t / u) : 0;
}

function Cam({ lift }: { lift: Lift }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const { y, z = 0, dist, tilt = 7 } = lift.view, wide = size.width / size.height;
    const d = dist * (wide < 1 ? 1 / Math.max(0.6, wide) : 1) * 0.92;
    camera.position.set(0, y + d * Math.sin(MathUtils.degToRad(tilt)), d * Math.cos(MathUtils.degToRad(tilt)));
    camera.lookAt(0, y, 0);
    camera.userData.shift = z;
    camera.updateProjectionMatrix();
  }, [camera, lift, size]);
  return null;
}

function Demo({ data, lift, load, ex, still, spin }: { data: AvatarData; lift: Lift; load: Load; ex: Exercise | null; still: number | null; spin: Spin }) {
  const { figure, meshes } = useFigure(data);
  const turn = useRef<Group>(null), bar = useRef<Group>(null), dl = useRef<Group>(null), dr = useRef<Group>(null), rope = useRef<Mesh>(null);
  const start = useRef<number | null>(null);
  const tmp = useMemo(() => new Object3D(), []);
  useEffect(() => {
    const b = figure.body;
    b.uAnatomy.value = 1;
    b.uRimGain.value = 0.5;
    MUSCLES.forEach((m, i) => {
      const c = ex?.credit[m] ?? 0;
      b.uColor.value[i]!.set(c === 1 ? '#00e5ff' : c ? '#0b7f99' : '#2b3e55');
      b.uGlow.value[i] = c === 1 ? 1 : c ? 0.35 : 0;
      b.uGrow.value[i] = 0.62;
    });
    meshes.coat.visible = false;
    meshes.aura.visible = false;
  }, [figure, meshes, ex]);
  useFrame(({ clock }) => {
    start.current ??= clock.elapsedTime;
    const t = still ?? repAt(clock.elapsedTime - start.current, ex?.tempo ?? '2-0-1-0');
    const held: Held = lift.pose(figure.rig, t, load);
    figure.pose();
    figure.body.uTime.value = clock.elapsedTime;
    if (turn.current) { turn.current.rotation.y = MathUtils.degToRad(-lift.view.turn) + spin.step(); }
    const mid = new Vector3().addVectors(held.L, held.R).multiplyScalar(0.5);
    bar.current?.position.copy(mid);
    for (const [g, p] of [[dl.current, held.L], [dr.current, held.R]] as const) if (g) {
      g.position.copy(load === 'dumbbell' && lift.name === 'Squat' ? mid : p);
      g.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), held.axis);
    }
    if (rope.current) {
      const top = new Vector3(0, 2.09, 0.48);
      tmp.position.copy(mid).add(top).multiplyScalar(0.5);
      tmp.lookAt(top);
      rope.current.position.copy(tmp.position);
      rope.current.quaternion.copy(tmp.quaternion);
      rope.current.rotateX(Math.PI / 2);
      rope.current.scale.y = mid.distanceTo(top);
    }
  });
  const goblet = load === 'dumbbell' && lift.name === 'Squat';
  return (
    <group ref={turn}>
      <group position={[0, 0, -(lift.view.z ?? 0)]}>
        <primitive object={meshes.body} /><primitive object={meshes.eyes} /><primitive object={meshes.hair} />
        <Stage kind={lift.stage} />
        {load === 'barbell' && <group ref={bar}><Barbell /></group>}
        {load === 'cable' && <><group ref={bar}><Cyl r={0.014} h={0.52} color={STEEL} rot={ALONG_X} /></group><mesh ref={rope}><cylinderGeometry args={[0.005, 0.005, 1, 8]} />{metal(STEEL)}</mesh></>}
        {load === 'dumbbell' && <><group ref={dl}><Dumbbell /></group>{!goblet && <group ref={dr}><Dumbbell /></group>}</>}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}><ringGeometry args={[1.02, 1.035, 96]} /><meshBasicMaterial color="#00e5ff" transparent opacity={0.35} /></mesh>
        <gridHelper args={[2.4, 12, '#12324a', '#0d2133']} />
      </group>
    </group>
  );
}

export default function FormScene({ lift, load, ex = null, still = null, className }: { lift: LiftId; load: Load; ex?: Exercise | null; still?: number | null; className?: string }) {
  const [data, setData] = useState<AvatarData | null>(null);
  const [failed, setFailed] = useState(false);
  const spin = useSpin();
  const L = LIFTS[lift];
  useEffect(() => { let on = true; loadAvatar('male').then((d) => on && setData(d), () => on && setFailed(true)); return () => { on = false; }; }, []);
  if (failed) return null;
  return (
    <div className={className} {...spin.bind} role="img" aria-label={`Animated form demo: ${ex?.name ?? L.name}. Drag to turn.`}>
      {data && (
        <Canvas flat dpr={[1, 2]} camera={{ fov: 30, near: 0.1, far: 20 }} gl={{ antialias: true, alpha: true, powerPreference: 'default' }} frameloop={still === null ? 'always' : 'demand'}>
          <hemisphereLight args={['#bfe9ff', '#0a1420', 1.1]} />
          <directionalLight position={[2, 4, 3]} intensity={2.2} />
          <directionalLight position={[-3, 2, -2]} intensity={1.2} color="#00e5ff" />
          <Cam lift={L} />
          <Demo key={lift + load} data={data} lift={L} load={load} ex={ex} still={still} spin={spin} />
        </Canvas>
      )}
    </div>
  );
}
