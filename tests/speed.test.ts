import { expect, it } from 'vitest';
import { cheapestDay, planDay } from '../src/engine/diet';
import { dailyTargets } from '../src/engine/macros';
it('plans a week fast enough to react while you tap', () => {
  const t = dailyTargets({ kg: 70, cm: 172, age: 22, sex: 'male' }, 'bulk', 4).train, run = (n: number) => { const t0 = performance.now(); cheapestDay({ target: { ...t, k: t.k + n }, diet: 'omni', prices: {} }); for (let i = 0; i < 7; i++) planDay({ target: t, diet: 'omni', prices: {}, seed: `${n}${i}`, budget: 150 }); return performance.now() - t0; };
  run(0);
  const best = Math.min(run(1), run(2), run(3));
  console.log(`week plan: ${best.toFixed(0)} ms`);
  expect(best).toBeLessThan(150);
});
