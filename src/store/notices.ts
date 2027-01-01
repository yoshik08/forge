import { create } from 'zustand';
import type { Pr } from '../engine/progress';

export interface NoticeLine { text: string; value?: string; tone?: 'crimson' }
export interface Notice { title: string; tone: 'cyan' | 'violet' | 'crimson'; big: string; sub?: string; lines: NoticeLine[] }
/** On-screen messages. Kept out of saved data on purpose. */
export const useNotices = create<{ queue: Notice[]; pr: (Pr & { at: number }) | null; show: (n: Notice) => void; next: () => void; flash: (p: Pr) => void; clearPr: () => void }>()((set) => ({
  queue: [], pr: null,
  show: (n) => set((s) => ({ queue: [...s.queue, n] })),
  next: () => set((s) => ({ queue: s.queue.slice(1) })),
  flash: (p) => set({ pr: { ...p, at: Date.now() } }),
  clearPr: () => set({ pr: null }),
}));
