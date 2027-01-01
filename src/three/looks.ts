/** How the avatar looks at each of the eight ranks, E to Shadow Monarch. */
export interface Look { rim: string; rim2: string; rimGain: number; seam: number; aura: number; shards: number; ring: number; coat: boolean; trim: number; eye: string; power: number }
const CYAN = '#00e5ff', VIOLET = '#7c3aed';
export const LOOKS: readonly Look[] = [
  { rim: '#4d6476', rim2: '#4d6476', rimGain: 0.35, seam: 0, aura: 0, shards: 0, ring: 0.12, coat: false, trim: 0, eye: '#7e95a5', power: 0 },
  { rim: '#3f9db5', rim2: '#4d6476', rimGain: 0.55, seam: 0.12, aura: 0, shards: 0, ring: 0.25, coat: false, trim: 0, eye: '#8fd3e2', power: 0.15 },
  { rim: CYAN, rim2: '#1787a0', rimGain: 0.75, seam: 0.45, aura: 0.1, shards: 40, ring: 0.45, coat: true, trim: 0, eye: CYAN, power: 0.3 },
  { rim: CYAN, rim2: '#1787a0', rimGain: 0.9, seam: 0.75, aura: 0.3, shards: 90, ring: 0.6, coat: true, trim: 0.25, eye: CYAN, power: 0.45 },
  { rim: CYAN, rim2: '#2f7bff', rimGain: 1.05, seam: 1, aura: 0.52, shards: 150, ring: 0.8, coat: true, trim: 0.6, eye: '#9ff6ff', power: 0.6 },
  { rim: CYAN, rim2: VIOLET, rimGain: 1.25, seam: 1.15, aura: 0.78, shards: 230, ring: 1, coat: true, trim: 1, eye: '#c9b8ff', power: 0.75 },
  { rim: '#9a6bff', rim2: CYAN, rimGain: 1.35, seam: 1.3, aura: 1, shards: 310, ring: 1, coat: true, trim: 1.15, eye: '#d8caff', power: 0.9 },
  { rim: VIOLET, rim2: '#b394ff', rimGain: 1.6, seam: 1.5, aura: 1.3, shards: 400, ring: 1, coat: true, trim: 1.3, eye: '#e4d9ff', power: 1 },
];
export const RANK_COLORS = ['#5b7185', '#3f8ea8', '#12a9c4', '#00e5ff', '#5aa2ff', '#8b5cf6', '#b06bff', '#e0b3ff'] as const;
