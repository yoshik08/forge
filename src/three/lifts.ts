import { Vector3 } from 'three';
import { Rig, SIDES, v, type Side } from './rig';

export type LiftId = 'squat' | 'bench' | 'deadlift' | 'ohp' | 'row' | 'pullup' | 'lunge' | 'rdl' | 'curl' | 'pushdown';
export type Load = 'barbell' | 'dumbbell' | 'none' | 'cable';
export interface Held {
  /** Centre of each fist. A barbell or cable bar spans both; dumbbells sit one in each. */
  L: Vector3; R: Vector3;
  /** Direction of the handle. */
  axis: Vector3;
}
export interface Lift {
  name: string;
  load: Load;
  stage: 'floor' | 'bench' | 'pullup' | 'cable';
  /** Camera: height it looks at, distance, and angle around the lifter in degrees (0 = front). */
  view: { y: number; z?: number; dist: number; turn: number; tilt?: number };
  /** t = 0 is the finish of the lift, t = 1 the bottom. */
  pose: (r: Rig, t: number, load: Load) => Held;
}

const rad = (d: number) => (d * Math.PI) / 180;
const mixN = (a: number, b: number, t: number) => a + (b - a) * t;
const m = (s: Side) => (s === 'L' ? 1 : -1);
const UP = v(0, 1, 0), DOWN = v(0, -1, 0), ACROSS = v(1, 0, 0);
const ANKLE = 0.076;

/** Plants both feet and keeps the knees over the toes. */
function stand(r: Rig, half: number, z = 0, yaw = 12, kneeOut = 0.25): void {
  for (const s of SIDES) r.leg(s, v(half * m(s), ANKLE, z), v(m(s) * kneeOut, 0, 1), 0, rad(yaw) * m(s));
}
/** Both hands on a handle that runs across the body, at `half` either side of `c`. */
function grip(r: Rig, c: Vector3, half: number, fingers: Vector3, pole: (s: Side) => Vector3, over: boolean, close = 1): Held {
  const out: Partial<Held> = {};
  for (const s of SIDES) {
    const p = v(c.x + half * m(s), c.y, c.z), thumb = v(over ? -m(s) : m(s), 0, 0);
    r.armTo(s, r.wristFor(s, p, fingers, thumb), pole(s), fingers, thumb, close);
    out[s] = p;
  }
  return { L: out.L!, R: out.R!, axis: ACROSS };
}
/** Arms hanging straight from the shoulders with a dumbbell in each hand. */
function hang(r: Rig, out = 0.06, grips = 1): Held {
  const o: Partial<Held> = {};
  for (const s of SIDES) {
    const sh = r.where(`uarm.${s}`), fingers = v(0.05 * m(s), -1, 0.02).normalize(), thumb = v(0, 0, 1);
    const p = v(sh.x + out * m(s), sh.y - r.arm * 0.985 - 0.07, sh.z + 0.02);
    r.armTo(s, r.wristFor(s, p, fingers, thumb), v(0.15 * m(s), 0, -1), fingers, thumb, grips);
    o[s] = p;
  }
  return { L: o.L!, R: o.R!, axis: v(0, 0, 1) };
}
/** Straight arms holding a bar at depth z: returns the height the bar must be at. */
function barBelow(r: Rig, half: number, z: number): number {
  const sh = r.where('uarm.L'), L = r.arm * 0.985 + 0.06;
  return sh.y - Math.sqrt(Math.max(0.01, L * L - (z - sh.z) ** 2 - (half - sh.x) ** 2));
}

/** A hip hinge: shins stay near vertical, the bar drags along the legs. */
function hinge(r: Rig, t: number, o: { pitch: number; drop: number; barZ: number; floor?: number; half: number; foot: number; load: Load }): Held {
  let drop = o.drop * t;
  for (let k = 0; k < 6; k++) {
    const hip = r.hipHeight - 0.012 - drop, pitch = rad(o.pitch * t);
    const at = (z: number) => r.trunk({ hips: v(0, hip, z), pitch, spine: pitch * 0.97, chest: pitch * 0.94, neck: pitch * 0.72, head: pitch * 0.5 });
    at(0);
    // Keep the shoulders just in front of the bar, as in a real pull.
    at(o.barZ + 0.035 * t - r.where('uarm.L').z - 0.02 * (1 - t));
    if (o.floor === undefined || t < 0.999) break;
    drop += barBelow(r, o.half, o.barZ) - o.floor;
  }
  stand(r, o.foot, -0.06, 8, 0.1);
  if (o.load === 'dumbbell') {
    const out: Partial<Held> = {};
    for (const s of SIDES) {
      const p = v(0.2 * m(s), barBelow(r, 0.2, o.barZ + 0.02), o.barZ + 0.02), f = v(0, -1, 0), th = v(-m(s) * 0.9, 0, 0.3).normalize();
      r.armTo(s, r.wristFor(s, p, f, th), v(0.3 * m(s), 0, -1), f, th);
      out[s] = p;
    }
    return { L: out.L!, R: out.R!, axis: ACROSS };
  }
  return grip(r, v(0, barBelow(r, o.half, o.barZ), o.barZ), o.half, DOWN, (s) => v(0.5 * m(s), 0, -1), true);
}

export const LIFTS: Record<LiftId, Lift> = {
  squat: {
    name: 'Squat', load: 'barbell', stage: 'floor', view: { y: 0.92, dist: 3.9, turn: 48 },
    pose: (r, t, load) => {
      const hip = mixN(r.hipHeight - 0.012, 0.44, t), pitch = rad(mixN(4, load === 'none' ? 34 : 41, t));
      const set = (z: number) => r.trunk({ hips: v(0, hip, z), pitch, spine: pitch * 0.98, chest: pitch * 0.9, neck: pitch * 0.35, head: pitch * 0.1 });
      set(0);
      const bar0 = r.point('chest', 0, 0.295, -0.115);
      set(-0.02 - (load === 'none' ? r.where('chest').z - 0.03 : bar0.z)); // the load stays over mid foot
      stand(r, 0.215, -0.06, 20, 0.5);
      if (load === 'none') {
        return grip(r, r.where('uarm.L').add(r.where('uarm.R')).multiplyScalar(0.5).add(v(0, mixN(-0.56, -0.02, t), mixN(0.1, 0.56, t))), 0.1, v(0, mixN(-1, 0, t), mixN(0.15, 1, t)).normalize(), (s) => v(m(s), -0.4, -0.3), true, 0.1);
      }
      if (load === 'dumbbell') {
        const c = r.point('chest', 0, 0.1, 0.27), o: Partial<Held> = {};
        for (const s of SIDES) {
          const p = c.clone().add(v(0.045 * m(s), 0, 0)), f = v(-0.25 * m(s), 0.75, 0.6).normalize(), th = v(0, 0.5, -0.85).normalize();
          r.armTo(s, r.wristFor(s, p, f, th), v(0.35 * m(s), -1, 0.1), f, th, 0.5);
          o[s] = p;
        }
        return { L: o.L!, R: o.R!, axis: UP };
      }
      const bar = r.point('chest', 0, 0.295, -0.115);
      return grip(r, bar, 0.36, v(0, 0.95, -0.3).normalize(), (s) => v(0.35 * m(s), -1, -0.45), true);
    },
  },
  bench: {
    name: 'Bench press', load: 'barbell', stage: 'bench', view: { y: 0.72, z: -0.15, dist: 3.5, turn: 62, tilt: 20 },
    pose: (r, t, load) => {
      r.trunk({ hips: v(0, 0.6, 0.05), pitch: rad(-88), spine: rad(-96), chest: rad(-92), neck: rad(-86), head: rad(-82) });
      for (const s of SIDES) { r.clavicle(s, -0.12, -0.14); r.leg(s, v(0.3 * m(s), ANKLE, 0.42), v(0.35 * m(s), 1, 0.5), 0, rad(14) * m(s)); }
      const sh = r.where('uarm.L'), reach = Math.sqrt((r.arm * 0.985) ** 2 - 0.16 ** 2) + 0.06;
      const c = v(0, mixN(sh.y + reach, r.point('chest', 0, 0.12, 0.185).y, t), mixN(sh.z + 0.02, sh.z + 0.15, t));
      const pole = (s: Side) => v(m(s), -0.75, 0.75);
      if (load === 'dumbbell') return grip(r, c.add(v(0, 0.03 * t, 0)), mixN(0.2, 0.37, t), UP, pole, true);
      return grip(r, c, 0.36, UP, pole, true);
    },
  },
  deadlift: {
    name: 'Deadlift', load: 'barbell', stage: 'floor', view: { y: 0.85, dist: 3.9, turn: 58 },
    pose: (r, t, load) => hinge(r, t, { pitch: 58, drop: 0.34, barZ: 0.11, floor: load === 'barbell' ? 0.225 : 0.3, half: 0.29, foot: 0.16, load }),
  },
  rdl: {
    name: 'Romanian deadlift', load: 'barbell', stage: 'floor', view: { y: 0.85, dist: 3.9, turn: 62 },
    pose: (r, t, load) => hinge(r, t, { pitch: 76, drop: 0.06, barZ: 0.11, half: 0.29, foot: 0.16, load }),
  },
  ohp: {
    name: 'Overhead press', load: 'barbell', stage: 'floor', view: { y: 1.15, dist: 4.3, turn: 34 },
    pose: (r, t, load) => {
      r.trunk({ hips: v(0, r.hipHeight - 0.008, -0.06), pitch: rad(-1), spine: rad(mixN(0, -5, t)), chest: rad(mixN(1, -8, t)), neck: 0, head: rad(mixN(4, -6, t)) });
      stand(r, 0.17, -0.06);
      for (const s of SIDES) r.clavicle(s, mixN(0.34, 0, t), 0);
      const sh = r.where('uarm.L');
      const c = v(0, mixN(sh.y + r.arm * 0.985 + 0.08, sh.y + 0.045, t), mixN(sh.z - 0.01, sh.z + 0.155, t));
      if (load === 'dumbbell') { c.y += 0.06 * t; c.z -= 0.1 * t; return grip(r, c, mixN(0.17, 0.36, t), UP, (s) => v(m(s), -0.4, 0.15), true); }
      return grip(r, c, 0.27, UP, (s) => v(0.45 * m(s), -0.8, 0.45), true);
    },
  },
  row: {
    name: 'Barbell row', load: 'barbell', stage: 'floor', view: { y: 0.8, dist: 3.7, turn: 64 },
    pose: (r, t, load) => {
      const p = rad(62);
      const set = (z: number) => r.trunk({ hips: v(0, r.hipHeight - 0.1, z), pitch: p, spine: p * 0.98, chest: p * 0.95, neck: p * 0.75, head: p * 0.55 });
      set(0);
      set(0.14 - r.where('uarm.L').z);
      stand(r, 0.18, -0.06, 10, 0.1);
      for (const s of SIDES) r.clavicle(s, 0, mixN(-0.28, 0.12, t));
      const z = mixN(0.02, 0.12, t), low = barBelow(r, 0.3, 0.12), top = r.point('chest', 0, 0, 0.2).y;
      const half = load === 'dumbbell' ? 0.27 : 0.32;
      return grip(r, v(0, mixN(top, low, t), z), half, v(0, -1, 0.05 * (1 - t)).normalize(), (s) => v(0.45 * m(s), 1, -0.9), true);
    },
  },
  pullup: {
    name: 'Pull-up', load: 'none', stage: 'pullup', view: { y: 1.5, dist: 4.5, turn: 154 },
    pose: (r, t) => {
      const BAR = 2.42, half = 0.33;
      const shoulder = mixN(BAR - 0.2, BAR - (r.arm * 0.95 + 0.075), t);
      const lean = rad(mixN(-16, -2, t));
      const set = (h: number, z: number) => r.trunk({ hips: v(0, h, z), pitch: lean * 0.6, spine: lean, chest: lean * 1.1, neck: lean * 0.4, head: rad(mixN(-14, -4, t)) });
      set(1, 0);
      set(1 + shoulder - r.where('uarm.L').y, 0);
      for (const s of SIDES) r.clavicle(s, mixN(-0.1, 0.38, t), 0);
      const z = r.where('uarm.L').z + mixN(0.2, 0.03, t);
      for (const s of SIDES) { const h = r.where(`uleg.${s}`); r.leg(s, v(0.07 * m(s), h.y - 0.78, h.z - 0.3), v(0.05 * m(s), 0, 1), rad(38), 0); }
      return grip(r, v(0, BAR, z), half, UP, (s) => v(m(s), -0.9, mixN(-0.35, 0.3, t)), true);
    },
  },
  lunge: {
    name: 'Lunge', load: 'dumbbell', stage: 'floor', view: { y: 0.85, z: 0.3, dist: 3.9, turn: 68 },
    pose: (r, t, load) => {
      // First third: step out. The rest: sink straight down.
      const step = Math.min(1, t / 0.45), sink = Math.max(0, (t - 0.3) / 0.7);
      const ease = (n: number) => n * n * (3 - 2 * n);
      const z = 0.36 * ease(step), hip = mixN(r.hipHeight - 0.012, 0.5, ease(sink));
      r.trunk({ hips: v(0, hip, z - 0.03), pitch: rad(4 * sink), spine: rad(5 * sink), chest: rad(5 * sink), neck: 0, head: 0 });
      r.leg('L', v(0.11, ANKLE + 0.09 * Math.sin(Math.PI * step), 0.74 * ease(step) - 0.06), v(0.05, 0, 1));
      const heel = ease(Math.min(1, t * 1.5));
      r.leg('R', v(-0.11, ANKLE + 0.125 * heel, -0.06 - 0.02 * heel), v(-0.05, -0.6 * sink, 1), rad(58) * heel);
      return hang(r, 0.07, load === 'none' ? 0.3 : 1);
    },
  },
  curl: {
    name: 'Biceps curl', load: 'barbell', stage: 'floor', view: { y: 1.05, dist: 3.5, turn: 40 },
    pose: (r, t, load) => {
      r.trunk({ hips: v(0, r.hipHeight - 0.008, -0.06), pitch: 0, spine: rad(-1), chest: rad(-2), neck: 0, head: rad(2) });
      stand(r, 0.16, -0.06);
      const sh = r.where('uarm.L'), upper = r.len('uarm.L', 'farm.L'), fore = r.len('farm.L', 'hand.L') + 0.07;
      const a = rad(mixN(128, 14, t)); // elbow angle from hanging straight
      const elbow = v(0, sh.y - upper * 0.985, sh.z - 0.015 + 0.05 * (1 - t));
      const dir = v(0, -Math.cos(a), Math.sin(a));
      const c = elbow.clone().addScaledVector(dir, fore);
      return grip(r, c, load === 'dumbbell' ? 0.27 : 0.245, dir, (s) => v(0.12 * m(s), -0.25, -1), false);
    },
  },
  pushdown: {
    name: 'Triceps pushdown', load: 'cable', stage: 'cable', view: { y: 1.1, z: 0.15, dist: 3.9, turn: 58 },
    pose: (r, t) => {
      const lean = rad(9);
      r.trunk({ hips: v(0, r.hipHeight - 0.02, -0.14), pitch: lean * 0.8, spine: lean, chest: lean, neck: lean * 0.5, head: 0 });
      stand(r, 0.15, -0.08, 8, 0.1);
      const sh = r.where('uarm.L'), upper = r.len('uarm.L', 'farm.L'), fore = r.len('farm.L', 'hand.L') + 0.07;
      const a = rad(mixN(6, 104, t));
      const elbow = v(0, sh.y - upper * 0.97, sh.z + 0.02), dir = v(0, -Math.cos(a), Math.sin(a));
      return grip(r, elbow.addScaledVector(dir, fore), 0.19, dir, (s) => v(0.3 * m(s), -0.15, -1), true);
    },
  },
};

/** Calm standing pose for the avatar screen. Ranks stand taller and wider. */
export function idle(r: Rig, time: number, power: number): void {
  const b = Math.sin(time * 1.5) * 0.5 + 0.5;
  r.trunk({ hips: v(0, r.hipHeight - 0.012, 0), pitch: rad(-1), spine: rad(-1 - 1.2 * b - power), chest: rad(1 - 2 * b - 2 * power), neck: rad(2), head: rad(3 - 3 * power), yaw: 0 });
  stand(r, 0.15 + 0.06 * power, 0, 14, 0.15);
  for (const s of SIDES) {
    r.clavicle(s, 0.02 + 0.025 * b, 0);
    const sh = r.where(`uarm.${s}`);
    const w = v(sh.x + m(s) * (0.16 + 0.07 * power), sh.y - r.arm * 0.955, sh.z + 0.06);
    r.armTo(s, w, v(0.55 * m(s), 0, -1), v(-0.05 * m(s), -1, 0.1).normalize(), v(-0.35 * m(s), 0, 1).normalize(), 0.45 + 0.35 * power);
  }
}
