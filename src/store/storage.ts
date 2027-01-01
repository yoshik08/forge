import { del, get, set } from 'idb-keyval';
import type { StateStorage } from 'zustand/middleware';

/** IndexedDB storage for Zustand, with a cross-tab signal so two open windows never fight over old data. */
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('forge-store');
let failed = false;
const onFail = new Set<() => void>();
export const storageFailed = () => failed;
export const watchStorage = (fn: () => void) => { onFail.add(fn); return () => { onFail.delete(fn); }; };
const fail = (e: unknown) => { console.warn('FORGE could not write to this browser\'s storage', e); if (!failed) { failed = true; onFail.forEach((f) => f()); } };

// Writes are queued so a fast run of taps always lands in order.
let queue: Promise<void> = Promise.resolve();
export const idbStorage: StateStorage = {
  getItem: async (k) => { try { return (await get<string>(k)) ?? null; } catch (e) { fail(e); return null; } },
  setItem: (k, v) => {
    queue = queue.then(() => set(k, v)).then(() => { channel?.postMessage(k); }, fail);
    return queue;
  },
  removeItem: (k) => { queue = queue.then(() => del(k)).catch(fail); return queue; },
};
export const onOtherTab = (fn: () => void) => {
  const h = () => fn();
  channel?.addEventListener('message', h);
  return () => channel?.removeEventListener('message', h);
};
