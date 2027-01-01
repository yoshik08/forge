// Dev-only contact sheet: /dev/avatar.html?ranks=0,2,5,7&build=female&mode=anatomy&face=back
import { createRoot } from 'react-dom/client';
import { MUSCLES, type Muscle } from '../src/engine/types';
import AvatarScene, { type Fatigue } from '../src/three/AvatarScene';
const q = new URLSearchParams(location.search);
const ranks = (q.get('ranks') ?? '0,2,5,7').split(',').map(Number), anatomy = q.get('mode') === 'anatomy';
const per = <T,>(f: (m: Muscle, i: number) => T) => Object.fromEntries(MUSCLES.map((m, i) => [m, f(m, i)])) as Record<Muscle, T>;
createRoot(document.getElementById('root')!).render(
  <div style={{ display: 'flex' }}><style>{'.cell{width:390px;height:620px}'}</style>
    {ranks.map((r) => <AvatarScene key={r} build={q.get('build') === 'female' ? 'female' : 'male'} mode={anatomy ? 'anatomy' : 'hunter'} rank={r} aura="ember" face={q.get('face') === 'back' ? 'back' : 'front'} className="cell"
      muscleRank={per((_, i) => (anatomy ? (i + r) % 8 : r))} fatigue={per((_, i): Fatigue => (anatomy && i % 5 === 1 ? 'fatigued' : anatomy && i % 5 === 3 ? 'recovering' : 'fresh'))} />)}
  </div>,
);
