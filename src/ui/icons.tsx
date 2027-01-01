import type { SVGProps } from 'react';
const PATHS = {
  train: 'M4 9v6M7 6.5v11M17 6.5v11M20 9v6M7 12h10',
  progress: 'M4 19h16M7 15l4-5 3 3 5-7',
  food: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 3c-2 1.5-3 4.500-3 8h3zM17 11v10',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  swap: 'M4 8h14l-4-4M20 16H6l4 4',
  form: 'M9 5l10 7-10 7z',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7',
  chevron: 'M9 6l6 6-6 6',
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={PATHS[name]} />
    </svg>
  );
}
