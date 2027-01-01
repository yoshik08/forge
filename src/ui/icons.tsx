import type { SVGProps } from 'react';
/** Drawn for FORGE on a 24px grid: straight cuts, square joins. */
const PATHS = {
  quest: 'M5 4h14v16H5zM9 8h6M9 12h6M9 16h3',
  hunter: 'M12 3l3 3-3 4-3-4zM5 21v-6l4-3h6l4 3v6M9 21v-4M15 21v-4',
  gate: 'M4 21V9l8-6 8 6v12M9 21v-8l3-3 3 3v8M2 21h20',
  fuel: 'M7 3v7M4 3v5l3 2 3-2V3M7 10v11M17 3c-2 2-3 5-3 9h3zM17 12v9',
  system: 'M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4M14 4v4M6 10v4M12 16v4',
  swap: 'M4 8h14l-4-4M20 16H6l4 4',
  form: 'M12 3v4M7 10h10M12 7v7M12 14l-4 7M12 14l4 7M4 7v6M20 7v6',
  check: 'M4 12l6 6L20 6',
  close: 'M5 5l14 14M19 5L5 19',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  play: 'M7 4l12 8-12 8z',
  alert: 'M12 3v11M12 19v1',
  flame: 'M12 3l5 7-2 2 3 3-2 6H8l-2-6 4-4-1-3z',
  drop: 'M12 3l6 9v4l-3 5H9l-3-5v-4z',
  lock: 'M6 11h12v10H6zM9 11V6l3-3 3 3v5',
  share: 'M12 15V4M8 8l4-4 4 4M5 12v8h14v-8',
  chevron: 'M9 5l7 7-7 7',
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="miter" aria-hidden="true" {...rest}>
      <path d={PATHS[name]} />
    </svg>
  );
}
