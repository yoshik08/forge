// Dev-only contact sheet: open /dev/lifts.html?only=squat&load=barbell while `npm run dev` is running.
import { createRoot } from 'react-dom/client';
import { getEx } from '../src/engine/catalog';
import FormScene from '../src/three/FormScene';
import { DEMO } from '../src/three/demos';
import { LIFTS, type LiftId, type Load } from '../src/three/lifts';
const q = new URLSearchParams(location.search), only = q.get('only') as LiftId | null, load = q.get('load') as Load | null;
const id = Object.keys(DEMO).find((k) => DEMO[k]![0] === only && (!load || DEMO[k]![1] === load));
createRoot(document.getElementById('root')!).render(
  <div style={{ display: 'flex' }}>{only && [0, 0.5, 1].map((t) => <FormScene key={t} lift={only} load={load ?? LIFTS[only].load} ex={id ? getEx(id) : null} still={t} className="cell" />)}<style>{'.cell{width:360px;height:420px}'}</style></div>,
);
