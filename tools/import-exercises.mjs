// Joins tools/exercise-tags.txt with yuhonas/free-exercise-db (The Unlicense) and writes the app's data files.
// Usage: node tools/import-exercises.mjs [path/to/exercises.json]
// No image paths are ever copied: the dataset's images are not confirmed public domain.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const SOURCE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const PINNED_SHA256 = '92bc8e1dc8f083023edfdf3e10eae7e829e9f64d3d3631d7d268b438b38dc248';
const M = { ch: 'chest', ub: 'upperBack', mb: 'midBack', lb: 'lowerBack', fd: 'frontDelts', sd: 'sideDelts', rd: 'rearDelts', bi: 'biceps', tr: 'triceps', fo: 'forearms', qu: 'quads', ha: 'hamstrings', gl: 'glutes', ca: 'calves', co: 'core' };
const P = { hp: 'hPush', vp: 'vPush', hl: 'hPull', vl: 'vPull', hi: 'hinge', sq: 'squat', lu: 'lunge', cy: 'carry', co: 'core', is: 'isolation' };
const EQUIP = ['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band', 'other'];
const LEVEL = { beginner: 1, intermediate: 2, expert: 3 };

const raw = process.argv[2] ? readFileSync(process.argv[2]) : Buffer.from(await (await fetch(SOURCE)).arrayBuffer());
const sha = createHash('sha256').update(raw).digest('hex');
if (sha !== PINNED_SHA256) console.warn(`note: dataset changed since it was last reviewed (${sha})`);
const db = new Map(JSON.parse(raw).map((x) => [x.id, x]));
// Dataset aliases: entries whose ids contain characters we avoid would be listed here.
const fail = (line, why) => { throw new Error(`${why}\n  ${line}`); };

const out = [], steps = {}, seen = new Set();
for (const line of readFileSync(new URL('./exercise-tags.txt', import.meta.url), 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const f = line.split(';').map((s) => s.trim());
  const [id, prim, secs, pat, equip, kind, reps, rest, tempo, tier, ref, cues, ...opts] = f;
  if (f.length < 12) fail(line, 'missing columns');
  if (seen.has(id)) fail(line, 'duplicate id');
  seen.add(id);
  const own = /^(v4|fx)-/.test(id), src = db.get(id);
  if (!own && !src) fail(line, `not in free-exercise-db: ${id}`);
  if (!M[prim] || !P[pat] || !EQUIP.includes(equip) || !/^[CI]$/.test(kind)) fail(line, 'bad tag');
  const sets = { [M[prim]]: 1 };
  for (const s of secs.split(',').filter(Boolean)) {
    const k = M[s.replace('!', '')];
    if (!k || sets[k]) fail(line, `bad secondary ${s}`);
    sets[k] = s.endsWith('!') ? 1 : 0.5;
  }
  const [lo, hi] = reps.split('-').map(Number);
  if (!(lo > 0 && hi > lo)) fail(line, 'bad reps');
  if (!/^\d-\d-\d-\d$/.test(tempo)) fail(line, 'bad tempo');
  const c = cues.split('/').map((s) => s.trim());
  if (c.length !== 3 || c.some((s) => !s || s.length > 62)) fail(line, `need 3 short cues, got ${c.map((s) => s.length)}`);
  const o = Object.fromEntries(opts.join(';').split(';').flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean).map((s) => { const [k, v] = s.split('='); return [k, v ?? true]; }));
  const e = {
    id, name: o.n ?? src?.name ?? fail(line, 'needs a name'), primary: M[prim], credit: sets, pattern: P[pat], equip,
    compound: kind === 'C', lo, hi, rest: +rest, tempo, tier: +tier, ref: +ref, cues: c, level: src ? LEVEL[src.level] : 1,
  };
  if (o.bw) e.bw = +o.bw;
  if (o.start) e.start = +o.start;
  for (const k of ['uni', 'sec', 'assist', 'bar']) if (o[k]) e[k] = true;
  out.push(e);
  if (src?.instructions?.length) steps[id] = src.instructions;
}
writeFileSync(new URL('../src/data/exercises.json', import.meta.url), '[\n' + out.map((e) => JSON.stringify(e)).join(',\n') + '\n]\n');
writeFileSync(new URL('../src/data/steps.json', import.meta.url), JSON.stringify(steps, null, 0) + '\n');
const count = {};
for (const e of out) for (const g of [e.equip]) ((count[e.primary] ??= {})[g] = (count[e.primary][g] ?? 0) + 1);
console.log(`${out.length} exercises (${out.filter((e) => !/^(v4|fx)-/.test(e.id)).length} from free-exercise-db)`);
console.table(count);
const names = out.map((e) => e.name); for (const n of names) if (names.indexOf(n) !== names.lastIndexOf(n)) console.warn('duplicate name', n);
