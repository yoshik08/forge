import { MotionConfig, motion } from 'framer-motion';
import { lazy, Suspense, useEffect, useState } from 'react';
import { goTab, useTab, type Tab } from './lib/hooks';
import { Onboarding } from './pages/Onboarding';
import { QuestPage } from './pages/Quest';
import { storageFailed, watchStorage } from './store/storage';
import { useForge } from './store/store';
import { Cinematic } from './ui/Cinematic';
import { Icon, type IconName } from './ui/icons';
import { cx } from './ui/kit';
import { RestTimer } from './ui/RestTimer';

// The quest screen ships in the first download. Everything else loads behind it.
const loadHunter = () => import('./pages/Hunter'), loadGates = () => import('./pages/Gates'), loadFuel = () => import('./pages/Fuel'), loadSystem = () => import('./pages/System');
const HunterPage = lazy(() => loadHunter().then((m) => ({ default: m.HunterPage }))), GatesPage = lazy(() => loadGates().then((m) => ({ default: m.GatesPage })));
const FuelPage = lazy(() => loadFuel().then((m) => ({ default: m.FuelPage }))), SystemPage = lazy(() => loadSystem().then((m) => ({ default: m.SystemPage })));

const NAV: [Tab, string, IconName][] = [['quest', 'Quest', 'quest'], ['hunter', 'Hunter', 'hunter'], ['gates', 'Gates', 'gate'], ['fuel', 'Fuel', 'fuel'], ['system', 'System', 'system']];

function Nav({ tab }: { tab: Tab }) {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-void/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:inset-y-0 lg:right-auto lg:w-52 lg:border-t-0 lg:border-r lg:px-3 lg:py-8">
      <p className="mb-8 hidden px-3 font-display text-2xl font-bold lg:block">FORGE</p>
      <ul className="mx-auto flex max-w-xl lg:flex-col lg:gap-1">
        {NAV.map(([t, name, icon]) => (
          <li key={t} className="flex-1">
            <a href={`#/${t}`} aria-current={t === tab ? 'page' : undefined} className={cx('relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-base', t === tab ? 'text-cyan' : 'text-dim hover:text-ink')}>
              {t === tab && <motion.span layoutId="nav" className="absolute top-0 h-0.5 w-12 bg-cyan shadow-[0_0_14px_#00e5ff] lg:inset-y-2 lg:left-0 lg:h-auto lg:w-0.5" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <Icon name={icon} size={22} />{name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function App() {
  const [ready, setReady] = useState(useForge.persist.hasHydrated());
  const [broken, setBroken] = useState(storageFailed());
  const [redo, setRedo] = useState(false);
  const planned = useForge((s) => !!s.profile && !!s.plan), scan = useForge((s) => s.settings.scanlines), start = useForge((s) => s.plan?.seed);
  const tab = useTab();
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
  // Warm the other tabs once the first screen is settled, so switching is instant.
  useEffect(() => { if (!planned) return; const t = setTimeout(() => { void loadHunter(); void loadFuel(); void loadGates(); void loadSystem(); }, 1200); return () => clearTimeout(t); }, [planned]);
  useEffect(() => { document.body.classList.toggle('scan', scan); }, [scan]);
  if (!ready) return <div className="grid min-h-dvh place-items-center font-display text-3xl font-bold text-cyan" role="status">FORGE</div>;
  return (
    <MotionConfig reducedMotion="user">
      {broken && <p role="alert" className="relative z-50 bg-crimson px-4 py-2 text-center text-sm font-semibold text-void">This browser is blocking storage, so nothing will be saved. Turn off private browsing and reload.</p>}
      {!planned || redo ? <Onboarding /> : (
        <div className="lg:pl-52">
          <main className="mx-auto max-w-6xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-40 lg:px-10 lg:pt-10">
            {tab === 'quest' && <QuestPage />}
            <Suspense fallback={null}>
            {tab === 'hunter' && <HunterPage />}
            {tab === 'gates' && <GatesPage />}
            {tab === 'fuel' && <FuelPage />}
            {tab === 'system' && <SystemPage onRedo={() => { setRedo(true); goTab('quest'); }} />}
            </Suspense>
          </main>
          <Nav tab={tab} />
          <RestTimer />
          <Cinematic />
        </div>
      )}
    </MotionConfig>
  );
}
