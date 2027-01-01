import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import type { Days, Goal, Kit, Level, Profile } from '../engine/types';
import { buzz, chime } from '../lib/feedback';
import { findLocalV4, useForge } from '../store/store';
import { Icon } from '../ui/icons';
import { cx } from '../ui/kit';

interface Step { key: keyof Profile; ask: string; options: [value: string | number, name: string, hint: string][] }
const STEPS: Step[] = [
  { key: 'goal', ask: 'What is your goal?', options: [['cut', 'Cut', 'Lose fat, keep strength'], ['bulk', 'Lean Bulk', 'Gain muscle slowly'], ['recomp', 'Recomp', 'Same weight, more muscle']] },
  { key: 'days', ask: 'How many days a week?', options: [[3, '3 days', 'Full body'], [4, '4 days', 'Upper and lower'], [5, '5 days', 'Push, pull, legs, upper, lower'], [6, '6 days', 'Push, pull, legs, twice']] },
  { key: 'kit', ask: 'What can you train with?', options: [['gym', 'Full Gym', 'Bars, machines, cables, dumbbells'], ['dumbbells', 'Dumbbells Only', 'A bench and pull-up bar help'], ['cables', 'Cables', 'A cable station, no free weights'], ['bodyweight', 'Bodyweight', 'You need something to hang from']] },
  { key: 'level', ask: 'How long have you trained?', options: [['beginner', 'Beginner', 'Under a year'], ['intermediate', 'Intermediate', 'One to three years'], ['advanced', 'Advanced', 'Over three years']] },
];

export function Onboarding() {
  const old = useForge((s) => s.profile), onboard = useForge((s) => s.onboard), importV4 = useForge((s) => s.importV4);
  const [n, setN] = useState(0);
  const [draft, setDraft] = useState<Partial<Profile>>({});
  const step = STEPS[n]!;
  const pick = (v: string | number) => {
    const next = { ...draft, [step.key]: v };
    setDraft(next);
    buzz();
    if (n < STEPS.length - 1) { setN(n + 1); return; }
    onboard({ goal: next.goal as Goal, days: next.days as Days, kit: next.kit as Kit, level: next.level as Level });
    if (!old) {
      const v4 = findLocalV4();
      if (v4) { const c = importV4(v4); useForge.setState({ v4Note: `${c} sessions from FORGE v4 were added to your history.` }); }
    }
    chime('level');
  };
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4 py-8">
      <div className="sys p-5 pt-9 sm:p-8 sm:pt-11">
        <p className="plate absolute -top-3.5 left-1/2 -translate-x-1/2"><Icon name="alert" size={14} />System Notification</p>
        <div className="mb-6 flex gap-1.5" role="img" aria-label={`Step ${n + 1} of 4`}>
          {STEPS.map((s, i) => <span key={s.key} className={cx('h-1 flex-1 transition-colors', i <= n ? 'bg-cyan shadow-[0_0_10px_#00e5ff]' : 'bg-white/10')} />)}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={n} initial={{ x: 26, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -26, opacity: 0 }} transition={{ duration: 0.14 }}>
            <h1 className="mb-5 text-3xl leading-tight font-semibold sm:text-4xl">{step.ask}</h1>
            <div className="space-y-3">
              {step.options.map(([v, name, hint]) => (
                <button key={v} type="button" onClick={() => pick(v)} className="btn group min-h-17 w-full justify-between px-4 text-left">
                  <span><span className="block font-display text-lg">{name}</span><span className="block text-sm font-normal text-dim">{hint}</span></span>
                  <Icon name="chevron" className="text-cyan opacity-60 transition-transform group-hover:translate-x-1" />
                </button>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
        {n > 0 && <button type="button" className="btn btn-bare mt-4 -ml-4 text-dim" onClick={() => setN(n - 1)}>Back</button>}
      </div>
    </main>
  );
}
