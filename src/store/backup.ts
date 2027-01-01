import { findEx } from '../engine/catalog';
import { FOODS } from '../engine/diet';
import { readV4 } from '../engine/importV4';
import { DATA_KEYS, useForge, type Data } from './store';

export function exportText(): string {
  const s = useForge.getState();
  return JSON.stringify({ app: 'forge', version: 5, exportedAt: new Date().toISOString(), data: Object.fromEntries(DATA_KEYS.map((k) => [k, s[k]])) });
}

export async function saveFile(name: string, text: string): Promise<void> {
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Every exercise a backup mentions must exist, or the app could not draw it. */
function validData(d: unknown): d is Data {
  if (!isObj(d) || !Array.isArray(d.history) || !isObj(d.settings) || !isObj(d.body)) return false;
  const okSession = (s: unknown): boolean => isObj(s) && typeof s.date === 'string' && Array.isArray(s.items)
    && s.items.every((i) => isObj(i) && typeof i.ex === 'string' && !!findEx(i.ex) && isObj(i.target) && Array.isArray(i.sets)
      && i.sets.every((x) => isObj(x) && typeof x.ex === 'string' && !!findEx(x.ex) && Number.isFinite(x.kg) && Number.isFinite(x.reps)));
  if (!d.history.every(okSession) || (d.active !== null && !okSession(d.active))) return false;
  if (d.fuel !== undefined) {
    const f: unknown = d.fuel, okItem = (i: unknown) => isObj(i) && FOODS.some((x) => x.id === i.food) && Number.isFinite(i.g);
    if (!isObj(f) || !isObj(f.days) || !isObj(f.prices)) return false;
    if (!Object.values(f.days).every((x) => isObj(x) && isObj(x.target) && Array.isArray(x.eaten) && Array.isArray(x.extra) && x.extra.every(okItem) && Array.isArray(x.meals) && x.meals.every((m) => isObj(m) && Array.isArray(m.items) && m.items.every(okItem)))) return false;
  }
  if ((d.profile === null) !== (d.plan === null)) return false;
  return d.plan === null || (isObj(d.plan) && Array.isArray(d.plan.blocks) && d.plan.blocks.every((b) => isObj(b) && Array.isArray(b.sessions)
    && b.sessions.every((s) => isObj(s) && Array.isArray(s.slots) && s.slots.every((x) => isObj(x) && typeof x.ex === 'string' && !!findEx(x.ex)))));
}

/** Restores a v5 backup or adds the sessions from a v4 one. Returns a message for the user; throws if unreadable. */
export function importText(text: string): string {
  let j: unknown;
  try { j = JSON.parse(text); } catch { throw new Error('That file is not a FORGE backup.'); }
  if (isObj(j) && j.app === 'forge' && j.version === 5) {
    if (!validData(j.data)) throw new Error('This backup is damaged, so nothing was changed.');
    // Older or hand-edited backups may lack newer fields; defaults fill the gaps.
    useForge.getState().replaceAll(j.data);
    return 'Backup restored.';
  }
  const v4 = readV4(j, (id) => !!findEx(id));
  if (!v4) throw new Error('That file is not a FORGE backup.');
  const n = useForge.getState().importV4(v4);
  const skipped = v4.skippedSets ? ` ${v4.skippedSets} sets of custom exercises could not be matched.` : '';
  return `${n} v4 ${n === 1 ? 'session' : 'sessions'} added.${skipped}`;
}
