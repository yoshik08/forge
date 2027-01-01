import { useRef, useState, useSyncExternalStore } from 'react';
import { getEx } from '../engine/catalog';
import { today, WEEKDAYS } from '../engine/dates';
import { GOAL_NAME, KIT_NAME, LEVEL_NAME } from '../engine/types';
import { buzz, tone } from '../lib/feedback';
import { canInstall, install, isInstalled, onInstallChange } from '../lib/install';
import { exportText, importText, saveFile } from '../store/backup';
import { useForge } from '../store/store';
import { Section, Segmented, Sheet, Toggle } from '../ui/kit';

export function SettingsPage({ onRedo }: { onRedo: () => void }) {
  const s = useForge(), file = useRef<HTMLInputElement>(null), p = s.profile!, plan = s.plan!;
  const [msg, setMsg] = useState<string | null>(null), [ask, setAsk] = useState<'redo' | 'reset' | null>(null);
  const installable = useSyncExternalStore(onInstallChange, canInstall);
  const flip = (d: number) => s.setDays(plan.trainDays.includes(d) ? plan.trainDays.filter((x) => x !== d) : [...plan.trainDays, d]);
  return (
    <div>
      <h1 className="mb-8 text-[2.1rem] lg:text-5xl">Settings</h1>
      <div className="space-y-12 lg:grid lg:grid-cols-2 lg:items-start lg:gap-16 lg:space-y-0">
        <div className="space-y-12">
          <Section title="Plan" action={<button type="button" className="btn min-h-11 text-sm" onClick={() => setAsk('redo')}>Change</button>}>
            <dl>{([['Goal', GOAL_NAME[p.goal]], ['Workouts a week', p.days], ['Equipment', KIT_NAME[p.kit]], ['Experience', LEVEL_NAME[p.level]]] as const).map(([k, v]) => <div key={k} className="row flex min-h-12 items-center justify-between"><dt className="text-dim">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
            <h3 className="mt-6 mb-3 font-semibold">Training days</h3>
            <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Training days">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} type="button" className="chip min-h-11 justify-center px-0" aria-pressed={plan.trainDays.includes(d)} aria-label={WEEKDAYS[d]} onClick={() => flip(d)}>{WEEKDAYS[d]!.slice(0, 2)}</button>)}
            </div>
            <p className="mt-3 text-sm text-dim">Workouts run in order, so changing days never skips a muscle.</p>
          </Section>
          {plan.banned.length > 0 && <Section title="Swapped out for good"><ul>{plan.banned.map((id) => <li key={id} className="row flex min-h-13 items-center justify-between gap-3">{getEx(id).name}<button type="button" className="btn btn-bare -mr-4 text-sm text-dim" onClick={() => s.unban(id)}>Allow again</button></li>)}</ul></Section>}
        </div>
        <div className="space-y-12">
          <Section title="App">
            <Toggle label="Vibration" hint={'vibrate' in navigator ? undefined : 'Not supported by this browser'} on={s.settings.haptics} onChange={(haptics) => { s.patchSettings({ haptics }); setTimeout(() => buzz(30), 30); }} />
            <Toggle label="Sound when a rest ends" on={s.settings.sound} onChange={(sound) => { s.patchSettings({ sound }); if (sound) setTimeout(tone, 30); }} />
            <p className="mt-5 mb-2 font-semibold">Body</p>
            <Segmented label="Body" value={s.settings.build} onChange={(build) => s.patchSettings({ build })} options={[['male', 'Male'], ['female', 'Female']]} />
            <p className="mt-5 mb-2 font-semibold">3D</p>
            <Segmented label="3D" value={s.settings.view3d} onChange={(view3d) => s.patchSettings({ view3d })} options={[['auto', 'Auto'], ['on', 'Always'], ['off', 'Off']]} />
          </Section>
          {!isInstalled() && <Section title="Install">{installable ? <button type="button" className="btn btn-go w-full" onClick={() => void install()}>Install Forge</button> : <p className="text-dim">iPhone: open in Safari, tap Share, then Add to Home Screen. Android and desktop: use Install in the browser menu.</p>}</Section>}
          <Section title="Your data">
            <p className="text-dim">Everything stays on this device. Save a backup now and then, because clearing browser data deletes it.</p>
            <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" className="btn" onClick={() => void saveFile(`forge-${today()}.json`, exportText())}>Save backup</button><button type="button" className="btn" onClick={() => file.current?.click()}>Load backup</button></div>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file" onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try { setMsg(importText(await f.text())); } catch (x) { setMsg((x as Error).message); }
            }} />
            {msg && <p role="status" className="mt-3">{msg}</p>}
            <button type="button" className="btn btn-bare mt-2 -ml-4 text-sm text-bad" onClick={() => setAsk('reset')}>Erase everything</button>
          </Section>
        </div>
      </div>
      <Sheet open={ask === 'redo'} onClose={() => setAsk(null)} title="Make a new plan?">
        <p className="text-ink-2">Four taps, and a new block starts today. Your history and PRs stay.{s.active?.items.some((i) => i.sets.length) ? " Sets in today's open workout will be dropped." : ''}</p>
        <div className="mt-6 flex gap-2"><button type="button" className="btn flex-1" onClick={() => setAsk(null)}>Keep this one</button><button type="button" className="btn btn-go flex-1" onClick={() => { setAsk(null); onRedo(); }}>New plan</button></div>
      </Sheet>
      <Sheet open={ask === 'reset'} onClose={() => setAsk(null)} title="Erase everything?">
        <p className="text-ink-2">This deletes your plan, history, PRs and meals from this device. Only a backup can bring them back.</p>
        <div className="mt-6 flex gap-2"><button type="button" className="btn flex-1" onClick={() => setAsk(null)}>Keep my data</button><button type="button" className="btn btn-bad flex-1" onClick={() => { setAsk(null); s.reset(); }}>Erase</button></div>
      </Sheet>
    </div>
  );
}
