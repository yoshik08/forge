import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AdditiveBlending, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, ShaderMaterial } from 'three';
import { MUSCLES, type Muscle } from '../engine/types';
import { muscleAt, useFigure } from './Body';
import { idle } from './lifts';
import { loadAvatar, type AvatarData } from './loadAvatar';
import { LOOKS, RANK_COLORS, type Look } from './looks';
import { useSpin, type Spin } from './spin';

export type Fatigue = 'fresh' | 'recovering' | 'fatigued';
export type AuraStyle = 'ember' | 'vortex' | 'shards' | 'crown';
const STYLE: Record<AuraStyle, number> = { ember: 0, vortex: 1, shards: 2, crown: 3 };
export interface AvatarProps {
  build: 'male' | 'female';
  mode: 'hunter' | 'anatomy';
  /** 0..7, E to Shadow Monarch. */
  rank: number;
  muscleRank: Record<Muscle, number>;
  fatigue: Record<Muscle, Fatigue>;
  aura: AuraStyle;
  picked?: Muscle | null;
  onPick?: (m: Muscle) => void;
  /** Called when the device cannot keep up, so the page can fall back to 2D. */
  onSlow?: () => void;
  onFail?: () => void;
  face?: 'front' | 'back';
  still?: boolean;
  className?: string;
}

const MAX = 400;
function Shards({ look, style, k }: { look: Look; style: number; k: { uTime: { value: number } } }) {
  const { geometry, material } = useMemo(() => {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([0, 1, 0, -0.32, 0, 0, 0.32, 0, 0, 0, -1, 0], 3));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    const seed = new Float32Array(MAX * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      uniforms: { uTime: k.uTime, uA: { value: new Color() }, uB: { value: new Color() }, uStyle: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime, uStyle; varying float vA, vMix;
        void main() {
          float life = fract(aSeed.x + uTime * (.10 + .16 * aSeed.y));
          float ang = aSeed.z * 6.2832, rad = .28 + .5 * aSeed.w, y = life * 2.15;
          float size = .007 + .013 * aSeed.y;
          if (uStyle > .5 && uStyle < 1.5) { ang += life * 7.5 + uTime * .5; rad = .62 - .3 * life + .06 * aSeed.w; }
          else if (uStyle > 1.5 && uStyle < 2.5) { ang += uTime * (.25 + .3 * aSeed.y); rad = .62 + .26 * aSeed.w; y = .15 + 1.85 * aSeed.x + .05 * sin(uTime * 1.6 + aSeed.z * 30.); size *= 1.9; life = .5; }
          else if (uStyle > 2.5) { ang += uTime * .6; rad = .18 + .55 * abs(sin(aSeed.w * 3.14 + life * 3.)); y = .1 + life * 2.25; size *= 1.25; }
          vec3 c = vec3(cos(ang) * rad, y, sin(ang) * rad + .04);
          vec4 mv = modelViewMatrix * vec4(c, 1.);
          mv.xy += position.xy * size * (uStyle > 1.5 && uStyle < 2.5 ? 1. : 1. - .55 * life);
          vA = sin(life * 3.1416) * (.45 + .55 * aSeed.y); vMix = aSeed.w;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uA, uB; varying float vA, vMix; void main() { 
        gl_FragColor = vec4(mix(uA, uB, vMix) * vA * 1.3, vA);
        #include <colorspace_fragment>
      }`,
    });
    return { geometry: g, material: m };
  }, [k]);
  useEffect(() => {
    geometry.instanceCount = look.shards;
    (material.uniforms.uA!.value as Color).set(look.rim);
    (material.uniforms.uB!.value as Color).set(look.rim2);
    material.uniforms.uStyle!.value = style;
  }, [geometry, material, look, style]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={3} raycast={() => null} />;
}

function Sigil({ look, time }: { look: Look; time: { value: number } }) {
  const material = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uTime: time, uA: { value: new Color() }, uB: { value: new Color() }, uGain: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uGain; uniform vec3 uA, uB; varying vec2 vP;
      float ring(float r, float at, float w) { return smoothstep(w, 0., abs(r - at)); }
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x);
        float n = ring(r, .74, .006) + ring(r, .69, .003) + ring(r, .46, .004);
        n += ring(r, .715, .018) * step(.5, fract((a + uTime * .12) * 60. / 6.2832)) * .6;
        float tri = cos(3.14159 / 3. ) / cos(mod(a - uTime * .1, 2.0944) - 1.0472);
        n += ring(r, .69 * tri, .005) + ring(r, .69 * cos(1.0472) / cos(mod(a - uTime * .1 + 1.0472, 2.0944) - 1.0472), .005);
        float glow = exp(-r * r * 4.) * .32 * uGain;
        float alpha = (n * .75 + glow) * uGain * smoothstep(.95, .7, r);
        gl_FragColor = vec4(mix(uA, uB, smoothstep(.2, .75, r)) * alpha, alpha);
        #include <colorspace_fragment>
      }`,
  }), [time]);
  useEffect(() => { (material.uniforms.uA!.value as Color).set(look.rim2); (material.uniforms.uB!.value as Color).set(look.rim); material.uniforms.uGain!.value = look.ring; }, [material, look]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} material={material} raycast={() => null}><planeGeometry args={[2, 2]} /></mesh>;
}

/** Rising flame behind the figure. Always faces the camera. */
function Flame({ look, gain, time }: { look: Look; gain: { value: number }; time: { value: number } }) {
  const material = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uTime: time, uGain: gain, uA: { value: new Color() }, uB: { value: new Color() } },
    vertexShader: 'varying vec2 vP; void main() { vP = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uGain; uniform vec3 uA, uB; varying vec2 vP;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }
      void main() {
        vec2 p = vec2((vP.x - .5) * 2., vP.y);
        float n = fbm(vec2(p.x * 3.2, p.y * 3.4 - uTime * 1.15)), m = fbm(vec2(p.x * 6.5 + 9., p.y * 5. - uTime * 1.9));
        float half_w = mix(.62, .2, smoothstep(.1, 1., p.y)) * (.62 + .75 * n);
        float body = smoothstep(half_w, half_w * .25, abs(p.x)) * smoothstep(0., .12, p.y) * smoothstep(1., .5, p.y + .3 * (1. - n));
        float a = body * (.3 + 1.3 * m * m) * uGain * .8;
        gl_FragColor = vec4(mix(uB, uA, smoothstep(.15, .75, n)) * a, a);
        #include <colorspace_fragment>
      }`,
  }), [time, gain]);
  useEffect(() => { (material.uniforms.uA!.value as Color).set(look.rim); (material.uniforms.uB!.value as Color).set(look.rim2); }, [material, look]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh position={[0, 1.22, -0.55]} material={material} renderOrder={-1} raycast={() => null}><planeGeometry args={[2.3, 2.6]} /></mesh>;
}

const TIRED: Record<Fatigue, number> = { fresh: 0.62, recovering: 0.3, fatigued: 0.55 };
function Hunter({ data, spin, ...p }: AvatarProps & { data: AvatarData; spin: Spin }) {
  const { figure, meshes } = useFigure(data);
  const look = LOOKS[p.rank] ?? LOOKS[0]!;
  const turn = useRef<Group>(null);
  const anatomy = useRef(p.mode === 'anatomy' ? 1 : 0), aura = useRef(0);
  const goal = useRef<number[]>([]);
  const isHunter = p.mode === 'hunter';
  useEffect(() => {
    const b = figure.body;
    b.uRim.value.set(look.rim); b.uRim2.value.set(look.rim2); b.uEye.value.set(look.eye);
    MUSCLES.forEach((m, i) => {
      const r = p.muscleRank[m], tired = p.fatigue[m];
      b.uColor.value[i]!.set(RANK_COLORS[r]!);
      if (tired === 'fatigued') b.uColor.value[i]!.lerp(new Color('#ff2a5f'), 0.85);
      else if (tired === 'recovering') b.uColor.value[i]!.lerp(new Color('#141d2a'), 0.5);
      b.uGlow.value[i] = TIRED[tired] + (p.picked === m ? 0.9 : 0);
    });
    // Physique: each muscle grows with its own rank; overall rank lifts everything a little.
    goal.current = MUSCLES.map((m) => 0.12 + 0.125 * p.muscleRank[m] + 0.02 * p.rank);
  }, [figure, look, p.muscleRank, p.fatigue, p.picked, p.rank]);
  useFrame(({ clock }, dt) => {
    const b = figure.body, t = p.still ? 0 : clock.elapsedTime, ease = p.still ? 1 : 1 - Math.exp(-dt * 4);
    anatomy.current += ((isHunter ? 0 : 1) - anatomy.current) * ease;
    aura.current += ((isHunter ? look.aura : 0) - aura.current) * ease;
    b.uTime.value = t;
    b.uAnatomy.value = anatomy.current;
    b.uRimGain.value = look.rimGain * (1 - anatomy.current * 0.55);
    b.uSeam.value = look.seam;
    b.uTrim.value = look.trim;
    figure.aura.uGain.value = aura.current;
    goal.current.forEach((g, i) => { b.uGrow.value[i]! += (g - b.uGrow.value[i]!) * ease; });
    idle(figure.rig, t, look.power);
    figure.pose();
    meshes.coat.visible = look.coat && anatomy.current < 0.5;
    meshes.aura.visible = aura.current > 0.02;
    if (turn.current) turn.current.rotation.y = spin.step();
  });
  const click = (e: ThreeEvent<MouseEvent>) => { if (!p.onPick || spin.moved()) return; const m = muscleAt(e); if (m) { e.stopPropagation(); p.onPick(m); } };
  return (
    <>
    {isHunter && look.aura > 0 && <Flame look={look} gain={figure.aura.uGain} time={figure.body.uTime} />}
    <group ref={turn}>
      <primitive object={meshes.body} onClick={click} />
      <primitive object={meshes.eyes} /><primitive object={meshes.hair} /><primitive object={meshes.coat} /><primitive object={meshes.aura} />
      {isHunter && look.shards > 0 && !p.still && <Shards look={look} style={STYLE[p.aura]} k={figure.body} />}
      <Sigil look={look} time={figure.body.uTime} />
    </group>
    </>
  );
}

export default function AvatarScene(props: AvatarProps) {
  const [data, setData] = useState<AvatarData | null>(null);
  const [dpr, setDpr] = useState(() => Math.min(2, window.devicePixelRatio || 1));
  const [live, setLive] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const drops = useRef(0);
  const spin = useSpin(0.35);
  const { build, face, onFail, onSlow } = props;
  useEffect(() => { let on = true; loadAvatar(build).then((d) => on && setData(d), () => on && onFail?.()); return () => { on = false; }; }, [build, onFail]);
  useEffect(() => { spin.to(face === 'back' ? Math.PI + 0.35 : 0.35); }, [face, spin]);
  // Stop drawing when scrolled away or in the background.
  useEffect(() => {
    let seen = true;
    const set = () => setLive(seen && !document.hidden);
    const io = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; set(); });
    if (box.current) io.observe(box.current);
    document.addEventListener('visibilitychange', set);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', set); };
  }, []);
  return (
    <div ref={box} className={props.className} {...spin.bind} role="img" aria-label="Your hunter avatar. Drag to turn.">
      {data && (
        <Canvas flat dpr={dpr} camera={{ fov: 26, near: 0.1, far: 20, position: [0, 1.12, 4.75] }} onCreated={({ camera }) => camera.lookAt(0, 0.96, 0)} frameloop={props.still ? 'demand' : live ? 'always' : 'never'} gl={{ antialias: true, alpha: true }}>
          <PerformanceMonitor bounds={() => [24, 58]} onDecline={() => {
            drops.current++;
            if (drops.current <= 2) setDpr((d) => Math.max(1, d * 0.7));
            else if (drops.current === 4) onSlow?.();
          }} />
          <Hunter {...props} data={data} spin={spin} />
        </Canvas>
      )}
    </div>
  );
}
