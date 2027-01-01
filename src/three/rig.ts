import { Matrix4, Quaternion, Vector3 } from 'three';

/** [name, parent index, x, y, z] in metres. Left is +x, the figure faces +z. */
export type BoneDef = [name: string, parent: number, x: number, y: number, z: number];
export type Side = 'L' | 'R';
export const SIDES: readonly Side[] = ['L', 'R'];
export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

const X = v(1, 0, 0), Z = v(0, 0, 1);
const basis = (a: Vector3, b: Vector3): Matrix4 => {
  const x = a.clone().normalize();
  const y = b.clone().addScaledVector(x, -b.dot(x)).normalize();
  return new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y));
};
/** Rotation that carries direction a0 (with side b0) onto direction a (with side b). */
const carry = (a0: Vector3, b0: Vector3, a: Vector3, b: Vector3) =>
  new Quaternion().setFromRotationMatrix(basis(a, b).multiply(basis(a0, b0).transpose()));
const flatten = (p: Vector3, axis: Vector3) => p.clone().addScaledVector(axis, -p.dot(axis));

/** Joint between a and the (clamped) target for two bones of length l1 and l2, bending toward `pole`. */
export function twoBone(a: Vector3, target: Vector3, l1: number, l2: number, pole: Vector3): { mid: Vector3; end: Vector3; side: Vector3 } {
  const to = target.clone().sub(a);
  const d = Math.min(Math.max(to.length(), Math.abs(l1 - l2) + 1e-4), (l1 + l2) * 0.9995);
  to.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const side = flatten(pole, to);
  if (side.lengthSq() < 1e-8) side.copy(flatten(Z, to));
  side.normalize();
  return { mid: a.clone().addScaledVector(to, along).addScaledVector(side, off), end: a.clone().addScaledVector(to, d), side };
}

export interface Trunk { hips: Vector3; pitch: number; spine?: number; chest?: number; neck?: number; head?: number; yaw?: number }

/**
 * Poses the skeleton in world space: trunk first, then limbs by inverse kinematics,
 * so a hand target stays on the bar and a foot target stays on the floor.
 */
export class Rig {
  readonly rest: Vector3[];
  readonly pos: Vector3[];
  readonly rot: Quaternion[];
  private readonly at: Map<string, number>;
  constructor(readonly bones: readonly BoneDef[]) {
    this.rest = bones.map(([, , x, y, z]) => v(x, y, z));
    this.pos = this.rest.map((p) => p.clone());
    this.rot = bones.map(() => new Quaternion());
    this.at = new Map(bones.map(([n], i) => [n, i]));
  }
  i(name: string): number {
    const n = this.at.get(name);
    if (n === undefined) throw new Error(`No bone ${name}`);
    return n;
  }
  /** Bone length from `a` to its child `b` at rest. */
  len(a: string, b: string): number { return this.rest[this.i(a)]!.distanceTo(this.rest[this.i(b)]!); }
  dir0(a: string, b: string): Vector3 { return this.rest[this.i(b)]!.clone().sub(this.rest[this.i(a)]!).normalize(); }
  get hipHeight(): number { return this.rest[this.i('uleg.L')]!.y; }
  get arm(): number { return this.len('uarm.L', 'farm.L') + this.len('farm.L', 'hand.L'); }
  where(name: string): Vector3 { return this.pos[this.i(name)]!.clone(); }
  /** A point fixed to a bone, given as an offset from that bone's joint in the rest pose. */
  point(name: string, dx: number, dy: number, dz: number): Vector3 {
    const i = this.i(name);
    return v(dx, dy, dz).applyQuaternion(this.rot[i]!).add(this.pos[i]!);
  }
  private place(name: string, q: Quaternion): void {
    const i = this.i(name), p = this.bones[i]![1];
    this.rot[i]!.copy(q);
    if (p >= 0) this.pos[i]!.copy(this.rest[i]!).sub(this.rest[p]!).applyQuaternion(this.rot[p]!).add(this.pos[p]!);
  }
  trunk(t: Trunk): void {
    const yaw = new Quaternion().setFromAxisAngle(v(0, 1, 0), t.yaw ?? 0);
    const q = (a: number) => yaw.clone().multiply(new Quaternion().setFromAxisAngle(X, a));
    const spine = t.spine ?? t.pitch, chest = t.chest ?? spine, neck = t.neck ?? chest * 0.6;
    this.pos[this.i('hips')]!.copy(t.hips);
    this.place('hips', q(t.pitch));
    this.place('spine', q(spine));
    this.place('chest', q(chest));
    this.place('neck', q(neck));
    this.place('head', q(t.head ?? neck * 0.6));
    for (const s of SIDES) { this.clavicle(s, 0, 0); this.place(`uleg.${s}`, q(t.pitch)); }
  }
  /** Lifts (up) and brings forward (fwd) one shoulder, in radians. */
  clavicle(s: Side, up: number, fwd: number): void {
    const m = s === 'L' ? 1 : -1;
    const q = this.rot[this.i('chest')]!.clone()
      .multiply(new Quaternion().setFromAxisAngle(Z, up * m)).multiply(new Quaternion().setFromAxisAngle(v(0, 1, 0), -fwd * m));
    this.place(`clav.${s}`, q);
    this.place(`uarm.${s}`, q);
  }
  leg(s: Side, ankle: Vector3, pole: Vector3, pitch = 0, yaw = 0): void {
    const [U, L, F, T] = [`uleg.${s}`, `lleg.${s}`, `foot.${s}`, `toe.${s}`] as const;
    const hip = this.where(U);
    const { mid, end, side } = twoBone(hip, ankle, this.len(U, L), this.len(L, F), pole);
    this.place(U, carry(this.dir0(U, L), Z, mid.clone().sub(hip), side));
    this.place(L, carry(this.dir0(L, F), Z, end.clone().sub(mid), side));
    const turn = new Quaternion().setFromAxisAngle(v(0, 1, 0), yaw);
    this.place(F, turn.clone().multiply(new Quaternion().setFromAxisAngle(X, pitch)));
    this.place(T, turn.clone().multiply(new Quaternion().setFromAxisAngle(X, Math.min(pitch, 0))));
  }
  /** fingers = knuckle direction, thumb = thumb direction. grip 0 is an open hand, 1 a closed fist. */
  armTo(s: Side, wrist: Vector3, pole: Vector3, fingers: Vector3, thumb: Vector3, grip = 1): void {
    const [U, L, H, A, B, T] = [`uarm.${s}`, `farm.${s}`, `hand.${s}`, `fingA.${s}`, `fingB.${s}`, `thumb.${s}`] as const;
    const sh = this.where(U);
    const { mid, end, side } = twoBone(sh, wrist, this.len(U, L), this.len(L, H), pole);
    const b = end.clone().sub(mid), bend = side.negate(), u0 = this.dir0(U, L), l0 = this.dir0(L, H);
    this.place(U, carry(u0, l0, mid.clone().sub(sh), bend));
    const f0 = this.dir0(H, A), t0 = this.dir0(H, T);
    const plain = carry(l0, u0.clone().negate(), b, bend);
    const turned = carry(l0, t0, b, thumb);
    this.place(L, plain.slerp(turned, 0.55));
    const hand = carry(f0, t0, fingers, thumb);
    this.place(H, hand);
    const m = s === 'L' ? 1 : -1;
    const palm = new Vector3().crossVectors(fingers, thumb).multiplyScalar(m).normalize();
    const axis = new Vector3().crossVectors(fingers, palm).normalize();
    const curl = (n: number) => new Quaternion().setFromAxisAngle(axis, n * grip).multiply(hand);
    this.place(A, curl(1.25));
    this.place(B, curl(2.75));
    this.place(T, curl(0.5));
  }
  /** Wrist position that puts the centre of a closed fist on `p`. */
  wristFor(s: Side, p: Vector3, fingers: Vector3, thumb: Vector3): Vector3 {
    const m = s === 'L' ? 1 : -1;
    const palm = new Vector3().crossVectors(fingers, thumb).multiplyScalar(m).normalize();
    return p.clone().addScaledVector(fingers.clone().normalize(), -this.len(`hand.${s}`, `fingA.${s}`) * 0.92).addScaledVector(palm, -0.03);
  }
  /** Local rotation of bone i, ready for a THREE.Bone. */
  local(i: number, out: Quaternion): Quaternion {
    const p = this.bones[i]![1];
    return p < 0 ? out.copy(this.rot[i]!) : out.copy(this.rot[p]!).invert().multiply(this.rot[i]!);
  }
}
