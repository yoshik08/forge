import { lazy, Suspense, useEffect, useState } from 'react';
import { goTab, useTab, type Tab } from './lib/hooks';
import { Onboarding } from './pages/Onboarding';
import { TrainPage } from './pages/Train';
import { storageFailed, watchStorage } from './store/storage';
import { useForge } from './store/store';
import { Icon } from './ui/icons';
import { cx } from './ui/kit';
import { RestTimer } from './ui/RestTimer';

// Train ships in the first download. Everything else loads behind it.
const loadProgress = () => import('./pages/Progress'), loadFood = () => import('./pages/Food'), loadSettings = () => import('./pages/Settings');
const ProgressPage = lazy(() => loadProgress().then((m) => ({ default: m.ProgressPage }))), FoodPage = lazy(() => loadFood().then((m) => ({ default: m.FoodPage }))), SettingsPage = lazy(() => loadSettings().then((m) => ({ default: m.SettingsPage })));
const NAV: [Tab, string][] = [['train', 'Train'], ['progress', 'Progress'], ['food', 'Food'], ['settings', 'Settings']];

function Nav({ tab }: { tab: Tab }) {
  return (
    <>
      {/* Keeps page text from colliding with the dock. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-28 bg-linear-to-t from-black from-35% to-transparent lg:hidden" />
      <nav aria-label="Main" className="fixed inset-x-0 bottom-[max(0.9rem,env(safe-area-inset-bottom))] z-20 mx-auto w-[91%] max-w-md rounded-full border border-line-2 bg-black lg:inset-y-0 lg:right-auto lg:bottom-0 lg:left-0 lg:mx-0 lg:w-56 lg:rounded-none lg:border-0 lg:border-r lg:border-line lg:px-4 lg:py-10">
        <p className="mb-8 hidden px-3 text-2xl font-extrabold lg:block" style={{ fontStretch: '118%' }}>Forge</p>
        <ul className="flex p-1 lg:flex-col lg:gap-1 lg:p-0">
          {NAV.map(([t, name]) => (
            <li key={t} className="flex-1"><a href={`#/${t}`} aria-current={t === tab ? 'page' : undefined} className={cx('flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[0.7rem] font-semibold transition-colors lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base', t === tab ? 'bg-white/12 text-ink' : 'text-dim hover:text-ink')}><Icon name={t} size={21} />{name}</a></li>
          ))}
        </ul>
      </nav>
    </>
  );
}

export function App() {
  const [ready, setReady] = useState(useForge.persist.hasHydrated()), [broken, setBroken] = useState(storageFailed()), [redo, setRedo] = useState(false);
  const planned = useForge((s) => !!s.profile && !!s.plan), start = useForge((s) => s.plan?.seed), tab = useTab();
  useEffect(() => {
    const off = useForge.persist.onFinishHydration(() => setReady(true));
    // Storage can finish loading between the first render and this effect.
    if (useForge.persist.hasHydrated()) setReady(true);
    return off;
  }, []);
  useEffect(() => watchStorage(() => setBroken(true)), []);
  useEffect(() => { setRedo(false); }, [start]);
  useEffect(() => { if (planned) void navigator.storage?.persist?.().catch(() => false); }, [planned]);
  useEffect(() => { scrollTo(0, 0); }, [tab]);
  // Warm the other tabs once the first screen is settled. If that fails, the tab simply loads when opened.
  useEffect(() => { if (!planned) return; const t = setTimeout(() => { [loadProgress, loadFood, loadSettings].forEach((f) => { f().catch(() => undefined); }); }, 1200); return () => clearTimeout(t); }, [planned]);
  if (!ready) return <div className="min-h-dvh" role="status" aria-label="Loading" />;
  return (
    <>
      {broken && <p role="alert" className="bg-bad px-4 py-2 text-center text-sm font-semibold text-black">This browser is blocking storage, so nothing will be saved. Turn off private browsing and reload.</p>}
      {!planned || redo ? <Onboarding /> : (
        <div className="lg:pl-56">
          <main className="mx-auto max-w-5xl px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-48 lg:px-12 lg:pt-12 lg:pb-24">
            {tab === 'train' && <TrainPage />}
            <Suspense fallback={null}>
              {tab === 'progress' && <ProgressPage />}
              {tab === 'food' && <FoodPage />}
              {tab === 'settings' && <SettingsPage onRedo={() => { setRedo(true); goTab('train'); }} />}
            </Suspense>
          </main>
          <Nav tab={tab} />
          <RestTimer />
        </div>
      )}
    </>
  );
}
