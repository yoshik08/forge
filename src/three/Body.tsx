import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { SkinnedMesh, type Skeleton } from 'three';
import { MUSCLES, type Muscle } from '../engine/types';
import { applyPose, makeSkeleton, type AvatarData } from './loadAvatar';
import { Rig } from './rig';
import { bodyMaterial, bodyUniforms, type BodyUniforms } from './shaders';

export interface Figure { rig: Rig; skeleton: Skeleton; body: BodyUniforms; pose: () => void }

/** Builds one posable figure from shared geometry. */
export function useFigure(data: AvatarData): { figure: Figure; meshes: { body: SkinnedMesh; eyes: SkinnedMesh } } {
  const made = useMemo(() => {
    const rig = new Rig(data.bones), skeleton = makeSkeleton(data.bones), body = bodyUniforms(), material = bodyMaterial(body);
    const mesh = (k: keyof AvatarData['geometry']) => { const s = new SkinnedMesh(data.geometry[k], material); s.bind(skeleton); s.frustumCulled = false; return s; };
    const meshes = { body: mesh('body'), eyes: mesh('eyes') };
    meshes.body.add(skeleton.bones[0]!);
    return { figure: { rig, skeleton, body, pose: () => applyPose(rig, skeleton) }, meshes, material };
  }, [data]);
  useEffect(() => () => { made.material.dispose(); made.figure.skeleton.dispose(); }, [made]);
  return made;
}

/** Which muscle a click landed on. */
export function muscleAt(e: ThreeEvent<MouseEvent>): Muscle | null {
  const mesh = e.object as SkinnedMesh, mask = mesh.geometry.getAttribute('aMask');
  if (!e.face || !mask) return null;
  for (const i of [e.face.a, e.face.b, e.face.c]) if (mask.getW(i) > 60) return MUSCLES[mask.getX(i)] ?? null;
  return null;
}
