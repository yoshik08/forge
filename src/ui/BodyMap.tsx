import map from '../data/bodymap.json';
import { MUSCLE_NAME, type Muscle } from '../engine/types';

interface Part { m: Muscle | null; id: string; d: string; side?: string }
const DATA = map as unknown as Record<'front' | 'back', Part[]>;
const BOX = { front: '22 70 680 1300', back: '746 70 680 1300' } as const;
// The artwork has one shape per shoulder; these cuts split the outer third off as the side delt.
const CUT = {
  front: { left: 'M0 240H260L192 444H0Z', right: 'M750 240H464L532 444H750Z' },
  back: { left: 'M724 240H984L916 444H724Z', right: 'M1500 240H1188L1256 444H1500Z' },
} as const;

export type Paint = (m: Muscle) => { color: string; glow?: boolean } | null;

/** 2D muscle map. Artwork: react-body-highlighter lineage, MIT (see licenses/muscle-map-MIT.txt). */
export function BodyMap({ view, paint, onPick, picked, className }: { view: 'front' | 'back'; paint: Paint; onPick?: (m: Muscle) => void; picked?: Muscle | null; className?: string }) {
  const uid = `bm-${view}`;
  const shape = (p: Part, key: string, m: Muscle | null, clip?: string) => {
    const look = m ? paint(m) : null;
    const active = m && onPick;
    return (
      <path key={key} d={p.d} clipPath={clip} fill={look?.color ?? '#1b2838'} stroke={picked && picked === m ? '#fff' : '#06080e'} strokeWidth={picked && picked === m ? 5 : 2.5}
        style={look?.glow ? { filter: `drop-shadow(0 0 9px ${look.color})` } : undefined}
        className={active ? 'cursor-pointer' : undefined} onClick={active ? () => onPick(m) : undefined}>
        {m && <title>{MUSCLE_NAME[m]}</title>}
      </path>
    );
  };
  return (
    <svg viewBox={BOX[view]} className={className} role="img" aria-label={`Muscle map, ${view}`}>
      <defs>
        {(['left', 'right'] as const).map((s) => (
          <g key={s}>
            <clipPath id={`${uid}-${s}-out`}><path d={CUT[view][s]} /></clipPath>
            <clipPath id={`${uid}-${s}-in`}><path clipRule="evenodd" d={`M0 0H1600V1500H0Z ${CUT[view][s]}`} /></clipPath>
          </g>
        ))}
      </defs>
      {DATA[view].map((p, i) => {
        if ((p.id === 'frontdelts' || p.id === 'reardelts') && p.side) {
          return <g key={i}>{shape(p, 'in', p.m, `url(#${uid}-${p.side}-in)`)}{shape(p, 'out', 'sideDelts', `url(#${uid}-${p.side}-out)`)}</g>;
        }
        return shape(p, String(i), p.m);
      })}
    </svg>
  );
}
