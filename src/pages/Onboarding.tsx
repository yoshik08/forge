import { useState } from 'react';
import type { Days, Goal, Kit, Level, Profile } from '../engine/types';
import { buzz } from '../lib/feedback';
import { useForge } from '../store/store';
import { Icon } from '../ui/icons';
import { cx } from '../ui/kit';

interface Step { key: keyof Profile; ask: string; options: [value: string | number, name: string, hint: string][] }
const STEPS: Step[] = [
  { key: 'goal', ask: 'What are you training for?', options: [['cut', 'Cut', 'Lose fat, keep strength'], ['bulk', 'Lean bulk', 'Gain muscle slowly'], ['recomp', 'Recomp', 'Same weight, more muscle']] },
  { key: 'days', ask: 'How many days a week?', options: [[3, '3 days', 'Full body'], [4, '4 days', 'Upper and lower'], [5, '5 days', 'Push, pull, legs, upper, lower'], [6, '6 days', 'Push, pull, legs, twice']] },
  { key: 'kit', ask: 'What can you train with?', options: [['gym', 'Full gym', 'Bars, machines, cables, dumbbells'], ['dumbbells', 'Dumbbells', 'A bench and pull-up bar help'], ['cables', 'Cables', 'A cable station, no free weights'], ['bodyweight', 'Bodyweight', 'You need something to hang from']] },
  { key: 'level', ask: 'How long have you trained?', options: [['beginner', 'Under a year', 'Beginner'], ['intermediate', 'One to three years', 'Intermediate'], ['advanced', 'Over three years', 'Advanced']] },
];

export function Onboarding() {
  const onboard = useForge((s) => s.onboard);
  const [n, setN] = useState(0), [draft, setDraft] = useState<Partial<Profile>>({});
  const step = STEPS[n]!;
  const pick = (v: string | number) => {
    const next = { ...draft, [step.key]: v };
    setDraft(next);
    buzz();
    if (n < STEPS.length - 1) setN(n + 1);
    else onboard({ goal: next.goal as Goal, days: next.days as Days, kit: next.kit as Kit, level: next.level as Level });
  };
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-8">
      <div className="flex min-h-11 items-center justify-between">
        {n > 0 ? <button type="button" className="btn btn-bare -ml-4 text-dim" onClick={() => setN(n - 1)}>Back</button> : <p className="font-bold" style={{ fontStretch: '118%' }}>Forge</p>}
        <div className="flex gap-1.5" role="img" aria-label={`Step ${n + 1} of 4`}>{STEPS.map((s, i) => <span key={s.key} className={cx('h-1 w-6 rounded-full', i <= n ? 'bg-white' : 'bg-white/20')} />)}</div>
      </div>
      <h1 className="mt-[14vh] mb-6 text-[2.4rem]">{step.ask}</h1>
      <div>
        {step.options.map(([v, name, hint]) => (
          <button key={v} type="button" onClick={() => pick(v)} className="row flex min-h-19 w-full items-center justify-between text-left">
            <span><span className="block text-lg font-semibold">{name}</span><span className="block text-sm text-dim">{hint}</span></span><Icon name="chevron" className="text-dim" />
          </button>
        ))}
      </div>
    </main>
  );
}
