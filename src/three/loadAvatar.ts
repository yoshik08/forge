import { Bone, BufferAttribute, BufferGeometry, Skeleton, type TypedArray, Vector3 } from 'three';
import type { BoneDef, Rig } from './rig';

interface Head {
  quant: number; count: number; muscles: string[]; bones: BoneDef[];
  groups: ['body' | 'eyes' | 'hair' | 'coat', number, number][];
  arrays: Record<string, [offset: number, size: number, type: string, width: number]>;
}
export interface AvatarData { bones: BoneDef[]; muscles: string[]; geometry: Record<'body' | 'eyes' | 'hair' | 'coat', BufferGeometry>; height: number }

const cache = new Map<string, Promise<AvatarData>>();
export function loadAvatar(build: 'male' | 'female'): Promise<AvatarData> {
  let p = cache.get(build);
  if (!p) {
    p = fetch(`/avatar/${build}.bin`).then((r) => { if (!r.ok) throw new Error(`Avatar ${r.status}`); return r.arrayBuffer(); }).then(parse);
    p.catch(() => cache.delete(build));
    cache.set(build, p);
  }
  return p;
}

export function parse(buf: ArrayBuffer): AvatarData {
  const dv = new DataView(buf);
  if (dv.getUint32(0, false) !== 0x46524741) throw new Error('Not a FORGE avatar file');
  const n = dv.getUint32(4, true), base = 8 + n;
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as Head;
  const TYPES = { int16: Int16Array, int8: Int8Array, uint8: Uint8Array, uint16: Uint16Array } as const;
  const arr = (k: string) => { const [o, size, t] = h.arrays[k]!; return new TYPES[t as keyof typeof TYPES](buf, base + o, size); };
  const metres = (k: string) => { const a = arr(k), f = new Float32Array(a.length); for (let i = 0; i < a.length; i++) f[i] = a[i]! / h.quant; return f; };
  const attr = (a: TypedArray, width: number, norm = false) => new BufferAttribute(a, width, norm);
  const shared: [string, BufferAttribute][] = [
    ['position', attr(metres('position'), 3)], ['aDelta', attr(metres('delta'), 3)], ['normal', attr(arr('normal'), 3, true)],
    ['aMask', attr(arr('mask'), 4)], ['aZone', attr(arr('zone'), 1)], ['skinIndex', attr(arr('skinIndex'), 4)], ['skinWeight', attr(arr('skinWeight'), 4, true)],
  ];
  const index = arr('index') as Uint16Array;
  const geometry = {} as AvatarData['geometry'];
  for (const [name, start, count] of h.groups) {
    const g = new BufferGeometry();
    for (const [k, a] of shared) g.setAttribute(k, a);
    g.setIndex(new BufferAttribute(index.subarray(start, start + count), 1));
    geometry[name] = g;
  }
  return { bones: h.bones, muscles: h.muscles, geometry, height: 1.8 };
}

export function makeSkeleton(defs: readonly BoneDef[]): Skeleton {
  const bones = defs.map(([name]) => { const b = new Bone(); b.name = name; return b; });
  defs.forEach(([, p, x, y, z], i) => {
    const b = bones[i]!;
    if (p < 0) b.position.set(x, y, z);
    else { const d = defs[p]!; b.position.set(x - d[2], y - d[3], z - d[4]); bones[p]!.add(b); }
  });
  bones[0]!.updateMatrixWorld(true);
  return new Skeleton(bones);
}

const hips = new Vector3();
export function applyPose(rig: Rig, skeleton: Skeleton): void {
  skeleton.bones.forEach((b, i) => { rig.local(i, b.quaternion); });
  skeleton.bones[0]!.position.copy(hips.copy(rig.pos[0]!));
}
