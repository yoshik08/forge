import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MUSCLES } from '../src/engine/types';
import { findEx } from '../src/engine/catalog';
import { DEMO } from '../src/three/demos';
import { LIFTS, type LiftId } from '../src/three/lifts';
import { parse } from '../src/three/loadAvatar';
import { Rig, SIDES } from '../src/three/rig';

const file = (n: string) => { const b = readFileSync(new URL(`../public/avatar/${n}.bin`, import.meta.url)); return parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
const data = { male: file('male'), female: file('female') };
const steps = Array.from({ length: 21 }, (_, i) => i / 20);

describe('avatar asset', () => {
  it.each(['male', 'female'] as const)('%s has every muscle on its own vertices and valid weights', (n) => {
    const d = data[n], mask = d.geometry.body.getAttribute('aMask'), w = d.geometry.body.getAttribute('skinWeight');
    expect(d.muscles).toEqual([...MUSCLES]);
    const count = MUSCLES.map(() => 0);
    for (let i = 0; i < mask.count; i++) if (mask.getW(i) > 128) count[mask.getX(i)]!++;
    MUSCLES.forEach((m, i) => expect(count[i], m).toBeGreaterThan(40));
    for (let i = 0; i < w.count; i += 37) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 2);
  });
});

describe('form animations', () => {
  const planted: LiftId[] = ['squat', 'bench', 'deadlift', 'ohp', 'row', 'rdl', 'curl', 'pushdown'];
  for (const [id, lift] of Object.entries(LIFTS) as [LiftId, (typeof LIFTS)[LiftId]][]) for (const build of ['male', 'female'] as const) {
    it(`${id} (${build}) keeps both hands on the load through the whole rep`, () => {
      const r = new Rig(data[build].bones);
      for (const t of steps) {
        const held = lift.pose(r, t, lift.load);
        for (const s of SIDES) {
          const fist = r.where(`fingA.${s}`).add(r.where(`hand.${s}`)).multiplyScalar(0.5);
          expect(fist.distanceTo(held[s]), `${s} hand at ${t}`).toBeLessThan(0.1);
        }
      }
    });
  }
  it.each(planted)('%s keeps the feet planted', (id) => {
    const r = new Rig(data.male.bones);
    const at = steps.map((t) => { LIFTS[id].pose(r, t, LIFTS[id].load); return SIDES.map((s) => r.where(`foot.${s}`)); });
    for (const p of at) p.forEach((f, i) => expect(f.distanceTo(at[0]![i]!)).toBeLessThan(0.015));
  });
  it('moves the bar the way each lift should', () => {
    const r = new Rig(data.male.bones), y = (id: LiftId, t: number) => LIFTS[id].pose(r, t, LIFTS[id].load).L.y;
    expect(y('deadlift', 1)).toBeCloseTo(0.225, 1); // plates on the floor
    expect(y('squat', 0) - y('squat', 1)).toBeGreaterThan(0.4);
    expect(y('ohp', 0)).toBeGreaterThan(1.95);
    expect(y('pullup', 0)).toBe(y('pullup', 1)); // the bar stays, the body moves
    LIFTS.squat.pose(r, 1, 'barbell');
    expect(r.where('uleg.L').y, 'squat reaches parallel').toBeLessThan(r.where('lleg.L').y + 0.03);
  });
  it('only lists exercises that exist, and covers all ten lifts', () => {
    for (const id of Object.keys(DEMO)) expect(findEx(id), id).toBeDefined();
    expect(new Set(Object.values(DEMO).map(([l]) => l)).size).toBe(10);
  });
});
