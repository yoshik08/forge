import { useSyncExternalStore } from 'react';

export type View3D = 'auto' | 'on' | 'off';
let webgl: boolean | null = null;
/** True when a WebGL 2 context can be created. Checked once. */
export function hasWebGL(): boolean {
  if (webgl === null) {
    try {
      const c = document.createElement('canvas'), gl = c.getContext('webgl2');
      webgl = !!gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { webgl = false; }
  }
  return webgl;
}
const weak = () => {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (n.deviceMemory ?? 8) <= 2 || n.hardwareConcurrency <= 2 || !!n.connection?.saveData;
};
export const use3D = (pref: View3D): boolean => pref !== 'off' && hasWebGL() && (pref === 'on' || !weak());

const mq = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
export const useReducedMotion = (): boolean =>
  useSyncExternalStore((fn) => { mq?.addEventListener('change', fn); return () => mq?.removeEventListener('change', fn); }, () => !!mq?.matches);
