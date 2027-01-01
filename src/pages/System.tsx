import { useRef, useState, useSyncExternalStore } from 'react';
import { getEx } from '../engine/catalog';
import { today, WEEKDAYS } from '../engine/dates';
import { GOAL_NAME, KIT_NAME, LEVEL_NAME } from '../engine/types';
import { buzz, chime } from '../lib/feedback';
import { exportText, importText, saveFile } from '../store/backup';
import { canInstall, install, isInstalled, onInstallChange } from '../lib/install';
import { useForge } from '../store/store';
import { Icon } from '../ui/icons';
import { Panel, Segmented, Sheet, Toggle } from '../ui/kit';

export function SystemPage({ onRedo }: { onRedo: () => void }) {
  const s = useForge();
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null), [ask, setAsk] = useState<'redo' | 'reset' | null>(null);
  const installable = useSyncExternalStore(onInstallChange, canInstall);
  const p = s.profile!, plan = s.plan!;
  const flip = (d: number) => s.setDays(plan.trainDays.includes(d) ? plan.trainDays.filter((x) => x !== d) : [...plan.trainDays, d]);
  return (
    <div>
    <h1 className="mb-6 text-4xl leading-none font-semibold lg:text-5xl">System</h1>
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="space-y-8">
        <Panel title="Training plan">
          <dl className="grid grid-cols-2 gap-3">
            {([['Goal', GOAL_NAME[p.goal]], ['Sessions a week', p.days], ['Equipment', KIT_NAME[p.kit]], ['Experience', LEVEL_NAME[p.level]]] as const).map(([k, v]) => <div key={k}><dt className="text-sm text-dim">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
          </dl>
          <button type="button" className="btn mt-4 w-full" onClick={() => setAsk('redo')}>Change plan</button>
          <h3 className="mt-6 mb-2 font-semibold">Quest days</h3>
          <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Quest days">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} type="button" className="chip min-h-11 justify-center px-0" aria-pressed={plan.trainDays.includes(d)} aria-label={WEEKDAYS[d]} onClick={() => flip(d)}>{WEEKDAYS[d]!.slice(0, 2)}</button>)}
          </div>
          <p className="mt-2 text-sm text-dim">Sessions run in order, so changing days never skips a muscle.</p>
        </Panel>
        {plan.banned.length > 0 && (
          <Panel title="Permanently swapped out" tone="quiet">
            <ul>{plan.banned.map((id) => <li key={id} className="flex min-h-12 items-center justify-between gap-3">{getEx(id).name}<button type="button" className="btn btn-bare text-cyan" onClick={() => s.unban(id)}>Allow again</button></li>)}</ul>
          </Panel>
        )}
      </div>
      <div className="space-y-8">
        <Panel title="Feedback" tone="quiet">
          <Toggle label="System chimes" hint="Set done, rest over, PR, level up" on={s.settings.sound} onChange={(sound) => { s.patchSettings({ sound }); if (sound) setTimeout(() => chime('set'), 30); }} />
          <Toggle label="Vibration" hint={'vibrate' in navigator ? 'A tap you can feel' : 'Not supported by this browser'} on={s.settings.haptics} onChange={(haptics) => { s.patchSettings({ haptics }); setTimeout(() => buzz(30), 30); }} />
          <Toggle label="Scanlines" on={s.settings.scanlines} onChange={(scanlines) => s.patchSettings({ scanlines })} />
        </Panel>
        <Panel title="Avatar" tone="quiet">
          <p className="mb-2 font-semibold">Body</p>
          <Segmented label="Avatar body" value={s.settings.build} onChange={(build) => s.patchSettings({ build })} options={[['male', 'Male'], ['female', 'Female']]} />
          <p className="mt-4 mb-2 font-semibold">3D</p>
          <Segmented label="3D view" value={s.settings.view3d} onChange={(view3d) => s.patchSettings({ view3d })} options={[['auto', 'Auto'], ['on', 'Always'], ['off', 'Off']]} />
          <p className="mt-2 text-sm text-dim">Auto switches to a flat muscle map on slow devices.</p>
        </Panel>
        {!isInstalled() && (
          <Panel title="Install" tone="quiet">
            <p className="text-dim">FORGE runs full screen and works with no signal once it is on your home screen.</p>
            {installable ? <button type="button" className="btn btn-go mt-3 w-full" onClick={() => void install()}>Install FORGE</button>
              : <p className="mt-2">iPhone: open in Safari, tap Share, then Add to Home Screen. Android and desktop: use Install in the browser menu.</p>}
          </Panel>
        )}
        <Panel title="Your data" tone="quiet">
          <p className="text-dim">Everything stays on this device. Save a backup now and then, because clearing browser data deletes it.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="btn" onClick={() => void saveFile(`forge-${today()}.json`, exportText())}><Icon name="share" />Save backup</button>
            <button type="button" className="btn" onClick={() => file.current?.click()}>Load backup</button>
          </div>
          <p className="mt-2 text-sm text-dim">Loading also accepts FORGE v4 exports and adds them to your history.</p>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file" onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try { setMsg(importText(await f.text())); } catch (x) { setMsg((x as Error).message); }
          }} />
          {msg && <p role="status" className="mt-3 border-l-2 border-cyan pl-3">{msg}</p>}
          <button type="button" className="btn btn-bare mt-3 -ml-4 text-crimson-lit" onClick={() => setAsk('reset')}>Erase everything</button>
        </Panel>
      </div>
      <Sheet open={ask === 'redo'} onClose={() => setAsk(null)} title="Build a new plan?">
        <p>Four taps, and a fresh block starts today. Your history and progress stay.{s.active ? ' Sets logged in today\'s open quest will be dropped.' : ''}</p>
        <div className="mt-5 flex gap-2"><button type="button" className="btn flex-1" onClick={() => setAsk(null)}>Keep this one</button><button type="button" className="btn btn-go flex-1" onClick={() => { setAsk(null); onRedo(); }}>New plan</button></div>
      </Sheet>
      <Sheet open={ask === 'reset'} onClose={() => setAsk(null)} title="Erase everything?" tone="crimson">
        <p>This deletes your plan, history and settings from this device. There is no undo unless you have a backup.</p>
        <div className="mt-5 flex gap-2"><button type="button" className="btn flex-1" onClick={() => setAsk(null)}>Keep my data</button><button type="button" className="btn btn-red flex-1" onClick={() => { setAsk(null); s.reset(); }}>Erase</button></div>
      </Sheet>
    </div>
    </div>
  );
}
