import { useEffect, useMemo } from 'react';
import { SkinnedMesh, type Skeleton } from 'three';
import { MUSCLES, type Muscle } from '../engine/types';
import type { ThreeEvent } from '@react-three/fiber';
import { applyPose, makeSkeleton, type AvatarData } from './loadAvatar';
import { Rig } from './rig';
import { auraMaterial, bodyMaterial, bodyUniforms, type AuraUniforms, type BodyUniforms } from './shaders';

export interface Figure { rig: Rig; skeleton: Skeleton; body: BodyUniforms; aura: AuraUniforms; pose: () => void }

/** Builds one posable figure from shared geometry. */
export function useFigure(data: AvatarData): { figure: Figure; meshes: { body: SkinnedMesh; eyes: SkinnedMesh; hair: SkinnedMesh; coat: SkinnedMesh; aura: SkinnedMesh } } {
  const made = useMemo(() => {
    const rig = new Rig(data.bones), skeleton = makeSkeleton(data.bones), body = bodyUniforms();
    const solid = bodyMaterial(body), cloth = bodyMaterial(body, true), aura = auraMaterial(body);
    const mesh = (k: keyof AvatarData['geometry'], m: typeof solid) => {
      const s = new SkinnedMesh(data.geometry[k], m);
      s.bind(skeleton);
      s.frustumCulled = false;
      return s;
    };
    const meshes = { body: mesh('body', solid), eyes: mesh('eyes', solid), hair: mesh('hair', cloth), coat: mesh('coat', cloth), aura: mesh('body', aura.material) };
    meshes.body.add(skeleton.bones[0]!);
    meshes.aura.renderOrder = 2;
    meshes.aura.raycast = () => {};
    return { figure: { rig, skeleton, body, aura: aura.uniforms, pose: () => applyPose(rig, skeleton) }, meshes, mats: [solid, cloth, aura.material] };
  }, [data]);
  useEffect(() => () => { made.mats.forEach((m) => m.dispose()); made.figure.skeleton.dispose(); }, [made]);
  return made;
}

/** Which muscle a click landed on. */
export function muscleAt(e: ThreeEvent<MouseEvent>): Muscle | null {
  const mesh = e.object as SkinnedMesh, mask = mesh.geometry.getAttribute('aMask');
  if (!e.face || !mask) return null;
  for (const i of [e.face.a, e.face.b, e.face.c]) if (mask.getW(i) > 60) return MUSCLES[mask.getX(i)] ?? null;
  return null;
}
