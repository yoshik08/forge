import { AnimatePresence, motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { addDays, pretty } from '../engine/dates';
import { cheapestDay, costOf, DIET_NAME, FILTER_NAME, findMeal, FOODS, getFood, itemText, macrosOf, mealSwaps, priceOf, proteinPrices, shoppingList, slotName, type DietType, type MealFilter, type PlannedMeal } from '../engine/diet';
import { GOAL_NAME, type BodyStats } from '../engine/types';
import { buzz, chime } from '../lib/feedback';
import { useToday } from '../lib/hooks';
import { eatenOf, fullBody, targetsOf, useForge, type FuelDay } from '../store/store';
import { Icon } from '../ui/icons';
import { Bar, Panel, Segmented, Sheet, Stepper, cx } from '../ui/kit';

const rs = (n: number) => `₹${Math.round(n).toLocaleString()}`;
const DIETS: [DietType, string][] = [['veg', DIET_NAME.veg], ['egg', DIET_NAME.egg], ['omni', DIET_NAME.omni]];
const NOTE = {
  minor: 'You are under 18, so FORGE plans at maintenance instead of a deficit. Talk to a doctor or dietitian before cutting.',
  underweight: 'Your weight is already low for your height, so FORGE plans at maintenance instead of a deficit.',
  floor: 'This is the lowest FORGE will go for a cut.',
} as const;

function BodyForm({ onDone, cta }: { onDone: () => void; cta: string }) {
  const s = useForge();
  const [b, setB] = useState<Required<BodyStats>>({ kg: s.body.kg ?? 70, cm: s.body.cm ?? 170, age: s.body.age ?? 25, sex: s.body.sex ?? s.settings.build });
  const [type, setType] = useState<DietType>(s.fuel.type ?? 'veg');
  const put = (p: Partial<BodyStats>) => setB((x) => ({ ...x, ...p }));
  return (
    <div>
      <Segmented label="Sex" value={b.sex} onChange={(sex) => put({ sex })} options={[['male', 'Male'], ['female', 'Female']]} />
      <div className="mt-3 flex gap-3">
        <Stepper small label="Weight" unit="kg" value={b.kg} step={0.5} min={30} max={250} onChange={(kg) => put({ kg })} />
        <Stepper small label="Height" unit="cm" value={b.cm} step={1} min={120} max={220} onChange={(cm) => put({ cm })} />
        <Stepper small label="Age" unit="years" value={b.age} step={1} min={13} max={90} onChange={(age) => put({ age: Math.round(age) })} />
      </div>
      <div className="mt-5"><Segmented label="Diet" value={type} onChange={setType} options={DIETS} /></div>
      <button type="button" className="btn btn-go mt-5 min-h-14 w-full text-lg" onClick={() => { useForge.setState((x) => ({ fuel: { ...x.fuel, type } })); s.setBody(b); s.setFuel({}); if (s.body.sex !== b.sex) s.patchSettings({ build: b.sex }); buzz(); onDone(); }}>{cta}</button>
    </div>
  );
}

function Energy({ d, water }: { d: FuelDay; water: number }) {
  const e = eatenOf(d), add = useForge((s) => s.addWater);
  const rows = [['Protein', e.p, d.target.p, 'var(--color-cyan)'], ['Carbs', e.c, d.target.c, '#5aa2ff'], ['Fat', e.f, d.target.f, 'var(--color-violet-lit)']] as const;
  return (
    <Panel title={d.training ? 'Training day' : 'Rest day'}>
      <div className="flex items-baseline justify-between gap-3">
        <p><span className="num text-5xl font-semibold">{Math.round(e.k).toLocaleString()}</span><span className="num text-dim"> / {d.target.k.toLocaleString()} kcal</span></p>
        <p className="num text-sm text-dim">{Math.max(0, Math.round(d.target.k - e.k)).toLocaleString()} left</p>
      </div>
      <div className="mt-3"><Bar value={e.k} max={d.target.k} label="Calories" height={10} /></div>
      <div className="mt-4 grid grid-cols-3 gap-4">
        {rows.map(([k, v, t, c]) => <div key={k}><p className="text-sm text-dim">{k}</p><p className="num mb-1.5"><span className="text-lg font-semibold">{Math.round(v)}</span><span className="text-sm text-dim">/{t} g</span></p><Bar value={v} max={t} color={c} label={k} height={5} /></div>)}
      </div>
      <div className="mt-5 flex items-center gap-2 border-t border-hair pt-4">
        <Icon name="drop" className="shrink-0 text-cyan" />
        <div className="min-w-0 flex-1"><p className="num mb-1 text-sm">{(d.water / 1000).toFixed(2)}<span className="text-dim"> / {(water / 1000).toFixed(1)} L water</span></p><Bar value={d.water} max={water} label="Water" height={5} /></div>
        {d.water > 0 && <button type="button" className="btn btn-bare px-2.5" aria-label="Remove 250 ml" onClick={() => add(-250)}><Icon name="minus" size={18} /></button>}
        <button type="button" className="btn px-3" onClick={() => { add(250); buzz(); }}>+250 ml</button>
      </div>
    </Panel>
  );
}

function Budget({ d, onPrices }: { d: FuelDay; onPrices: () => void }) {
  const s = useForge(), { budget, perWeek, type, prices } = s.fuel, by = perWeek ? 7 : 1;
  const low = useMemo(() => cheapestDay({ target: d.target, diet: type ?? 'veg', prices }), [d.target, type, prices]);
  const cost = d.meals.reduce((n, m) => n + costOf(m.items, prices), 0), floor = Math.ceil(low.cost);
  const best = proteinPrices(type ?? 'veg', prices).slice(0, 5), worst = best.at(-1)!.rs;
  const short = budget !== null && budget < floor;
  return (
    <Panel title="Budget protein" tone={short ? 'crimson' : 'cyan'}>
      {budget === null ? (
        <>
          <p>Set what you can spend. FORGE picks the foods that hit your protein for the least money.</p>
          <p className="mt-1 text-sm text-dim">Today's plan costs about {rs(cost)}. The least that reaches your targets is {rs(floor)}.</p>
          <button type="button" className="btn btn-go mt-4 w-full" onClick={() => s.setFuel({ budget: Math.ceil((floor * 1.35) / 10) * 10 })}>Set a budget</button>
        </>
      ) : (
        <>
          <div className="flex items-start gap-4">
            <div className="w-44 shrink-0"><Stepper small label="Budget" unit={`rupees a ${perWeek ? 'week' : 'day'}`} value={Math.round(budget * by)} step={perWeek ? 50 : 10} min={10} max={20000} onChange={(n) => s.setFuel({ budget: n / by })} /></div>
            <div className="min-w-0 flex-1 pt-2">
              <Segmented label="Budget period" value={perWeek ? 'week' : 'day'} onChange={(v) => s.setFuel({ perWeek: v === 'week' })} options={[['day', 'Day'], ['week', 'Week']]} />
              {short ? <p className="mt-3 text-sm text-crimson-lit">Too low for your targets. They need at least {rs(floor * by)}.</p>
                : <p className="mt-3 text-sm">Today costs <span className="num font-semibold text-cyan">{rs(cost)}</span> and gives <span className="num font-semibold text-cyan">{Math.round(d.meals.reduce((n, m) => n + macrosOf(m.items).p, 0))}</span> g of protein.</p>}
            </div>
          </div>
          {short && <button type="button" className="btn btn-red mt-4 w-full" onClick={() => s.setFuel({ budget: floor })}>Use {rs(floor * by)}</button>}
        </>
      )}
      <details className="mt-3 border-t border-hair pt-1"><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Cheapest protein, per 10 g</summary>
      <ul className="space-y-1.5 pb-2">
        {best.map(({ food, rs: n }) => <li key={food.id} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-3 text-sm"><span>{food.name}</span><span className="h-1.5 bg-cyan/70" style={{ width: `${Math.max(6, (n / worst) * 100)}%` }} /><span className="num text-right">₹{n.toFixed(1)}</span></li>)}
      </ul></details>
      <div className="mt-1 flex flex-wrap gap-x-2"><button type="button" className="btn btn-bare -ml-4 text-sm text-cyan" onClick={onPrices}>Edit prices</button>{budget !== null && <button type="button" className="btn btn-bare text-sm text-dim" onClick={() => s.setFuel({ budget: null })}>Remove limit</button>}</div>
    </Panel>
  );
}

function MealCard({ m, d, next, onSwap }: { m: PlannedMeal; d: FuelDay; next: boolean; onSwap: () => void }) {
  const toggle = useForge((s) => s.toggleEaten), prices = useForge((s) => s.fuel.prices);
  const meal = findMeal(m.meal), t = macrosOf(m.items), ate = d.eaten.includes(m.slot);
  if (!meal) return null;
  return (
    <article className={cx('border-b border-hair py-4 first:pt-0 last:border-0 last:pb-0', ate && 'opacity-70')}>
      <div className="flex items-baseline justify-between gap-3 text-sm"><p className="font-semibold text-cyan">{slotName(m.slot, d.training)}</p><p className="num text-dim">{meal.mins} min, {rs(costOf(m.items, prices))}</p></div>
      <h3 className="text-xl font-semibold">{meal.name}</h3>
      <p className="num mt-0.5 text-sm text-dim">{Math.round(t.k)} kcal, P {Math.round(t.p)}, C {Math.round(t.c)}, F {Math.round(t.f)}</p>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">{m.items.map((i) => <li key={i.food}>{itemText(i)}</li>)}</ul>
      <details className="mt-1"><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-dim">How to make it</summary>
        {meal.ahead && <p className="mb-1 text-sm text-cyan">{meal.ahead}</p>}
        <ol className="list-decimal space-y-1 pl-5 text-sm">{meal.steps.map((x) => <li key={x}>{x}</li>)}</ol>
      </details>
      <div className="mt-2 flex gap-2">
        <button type="button" className={cx('btn flex-[1.6]', ate ? 'border-cyan/60! text-cyan' : next && 'btn-go')} aria-pressed={ate} onClick={() => { toggle(m.slot); if (!ate) { chime('set'); buzz(18); } }}>{ate && <Icon name="check" size={18} />}{ate ? 'Eaten' : 'Ate this'}</button>
        <button type="button" className="btn flex-1" disabled={ate} onClick={onSwap}><Icon name="swap" size={18} />Swap</button>
      </div>
    </article>
  );
}

function MealSwap({ m, onClose }: { m: PlannedMeal | null; onClose: () => void }) {
  const { type, prices } = useForge((s) => s.fuel), swap = useForge((s) => s.swapMeal);
  const [diet, setDiet] = useState<DietType | null>(null), [extra, setExtra] = useState<MealFilter[]>([]);
  const on = diet ?? type ?? 'veg';
  const list = m ? mealSwaps(m, on, [on, ...extra], prices) : [];
  const flip = (f: MealFilter) => setExtra((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]));
  return (
    <Sheet open={!!m} onClose={onClose} title="Swap meal">
      <div className="mb-4 flex flex-wrap gap-2">
        {(['omni', 'veg', 'egg'] as const).map((f) => <button key={f} type="button" className="chip" aria-pressed={on === f} onClick={() => setDiet(f)}>{FILTER_NAME[f]}</button>)}
        {(['budget', 'quick'] as const).map((f) => <button key={f} type="button" className="chip" aria-pressed={extra.includes(f)} onClick={() => flip(f)}>{FILTER_NAME[f]}</button>)}
      </div>
      {list.length === 0 && <p className="text-dim">No other meal fits all of these filters. Turn one off.</p>}
      <ul className="space-y-2">
        {list.map((o) => { const x = findMeal(o.meal)!, t = macrosOf(o.items); return (
          <li key={o.meal}><button type="button" className="btn min-h-16 w-full justify-between py-2 text-left" onClick={() => { swap(o); buzz(); onClose(); }}>
            <span className="min-w-0"><span className="block">{x.name}</span><span className="num block text-sm font-normal text-dim">{Math.round(t.k)} kcal, P {Math.round(t.p)}, {x.mins} min</span></span><span className="num shrink-0 text-sm">{rs(costOf(o.items, prices))}</span>
          </button></li>); })}
      </ul>
    </Sheet>
  );
}

function PriceRow({ id }: { id: string }) {
  const prices = useForge((s) => s.fuel.prices), set = useForge((s) => s.setPrice);
  const f = getFood(id), mine = prices[id], egg = id === 'egg', by = egg ? 20 : 1;
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => { const n = Number(draft); if (draft !== null && draft.trim() && Number.isFinite(n) && n > 0 && n < 20000) set(id, n * by); setDraft(null); };
  return (
    <li className="border-b border-hair py-2.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`price-${id}`} className="font-semibold">{f.name}</label>
        <span className="flex items-center gap-1.5">₹<input id={`price-${id}`} inputMode="decimal" className="num h-11 w-20 border border-hair bg-white/5 px-2 text-right focus:border-cyan focus:outline-none" value={draft ?? String(Math.round((priceOf(id, prices) / by) * 100) / 100)} onFocus={(e) => { setDraft(e.target.value); e.target.select(); }} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /><span className="w-12 text-sm text-dim">{egg ? 'an egg' : f.unit === 'ml' ? 'a litre' : 'a kg'}</span></span>
      </div>
      <p className="text-xs text-dim">{mine !== undefined ? <>Your price. <button type="button" className="min-h-8 font-semibold text-cyan" onClick={() => set(id, null)}>Use {rs(f.rs / by)} again</button></> : <>{f.src}, {f.date}</>}</p>
    </li>
  );
}

function AddFood({ open, onClose }: { open: boolean; onClose: () => void }) {
  const add = useForge((s) => s.addFood);
  const [id, setId] = useState('banana'), [g, setG] = useState(100);
  const f = getFood(id), t = macrosOf([{ food: id, g }]);
  return (
    <Sheet open={open} onClose={onClose} title="Add something else">
      <div className="flex flex-wrap gap-2">{FOODS.map((x) => <button key={x.id} type="button" className="chip" aria-pressed={x.id === id} onClick={() => { setId(x.id); setG(x.id === 'egg' ? 50 : x.id === 'oil' ? 10 : 100); }}>{x.name}</button>)}</div>
      <div className="mx-auto mt-5 w-52"><Stepper label="Amount" unit={f.unit === 'ml' ? 'ml' : `grams, ${f.unit}`} value={g} step={Math.max(5, f.step)} min={1} max={2000} onChange={setG} /></div>
      <p className="num mt-4 text-center text-dim">{Math.round(t.k)} kcal, P {Math.round(t.p)}, C {Math.round(t.c)}, F {Math.round(t.f)}</p>
      <button type="button" className="btn btn-go mt-4 w-full" onClick={() => { add({ food: id, g }); buzz(); onClose(); }}>Add to today</button>
    </Sheet>
  );
}

export function FuelPage() {
  const s = useForge(), day = useToday();
  const t = useMemo(() => targetsOf(s), [s.body, s.profile]); // eslint-disable-line
  const [sheet, setSheet] = useState<'body' | 'shop' | 'prices' | 'add' | null>(null), [swapping, setSwapping] = useState<PlannedMeal | null>(null);
  const d = s.fuel.days[day];
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => s.fuel.days[addDays(day, i)]).filter((x): x is FuelDay => !!x), [s.fuel.days, day]);
  const shop = useMemo(() => shoppingList(week.map((x) => ({ meals: x.meals, macros: x.target, cost: 0 })), s.fuel.prices), [week, s.fuel.prices]);
  if (!t || !s.fuel.type || !d || !fullBody(s.body)) return (
    <div className="mx-auto max-w-xl">
      <header className="mb-6"><h1 className="text-4xl leading-none font-semibold lg:text-5xl">Fuel</h1><p className="mt-2 text-dim">One card, asked once. Calories depend on these, so FORGE will not guess them.</p></header>
      <Panel title="Your body"><BodyForm cta="Build my meals" onDone={() => scrollTo(0, 0)} /></Panel>
    </div>
  );
  const done = d.eaten.length === d.meals.length, shopText = shop.map((l) => itemText({ food: l.food, g: l.g })).join('\n');
  return (
    <div>
      <header className="mb-6 flex items-end justify-between gap-3">
        <div><p className="text-sm font-semibold text-cyan">{GOAL_NAME[s.profile!.goal]}, {DIET_NAME[s.fuel.type].toLowerCase()}</p><h1 className="text-4xl leading-none font-semibold lg:text-5xl">Fuel</h1></div>
        <button type="button" className="btn btn-bare -mr-3 text-sm text-cyan" onClick={() => setSheet('body')}>{s.body.kg} kg, edit</button>
      </header>
      {t.note && <p className="mb-6 border-l-2 border-crimson pl-3 text-sm">{NOTE[t.note]}</p>}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        <div className="space-y-8"><Energy d={d} water={t.water} /><Budget d={d} onPrices={() => setSheet('prices')} /></div>
        <div className="space-y-8">
          <Panel title="Today's meals" tone="quiet">
            <AnimatePresence initial={false}>{done && <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="mb-3 font-semibold text-cyan">All meals eaten. That feeds your VIT stat.</motion.p>}</AnimatePresence>
            {d.meals.map((m) => <MealCard key={m.slot} m={m} d={d} next={m === d.meals.find((x) => !d.eaten.includes(x.slot))} onSwap={() => setSwapping(m)} />)}
            {d.extra.length > 0 && <ul className="mt-4 border-t border-hair pt-3 text-sm">{d.extra.map((x, i) => <li key={i} className="flex min-h-11 items-center justify-between"><span>{itemText(x)}</span><button type="button" className="btn btn-bare px-3" aria-label={`Remove ${itemText(x)}`} onClick={() => s.removeFood(i)}><Icon name="close" size={16} /></button></li>)}</ul>}
            <button type="button" className="btn mt-4 w-full" onClick={() => setSheet('add')}><Icon name="plus" size={18} />Add something else</button>
          </Panel>
          <button type="button" className="btn min-h-14 w-full justify-between" onClick={() => setSheet('shop')}><span>Shopping list, 7 days</span><span className="num text-dim">{rs(shop.reduce((n, l) => n + l.rs, 0))}</span></button>
          <p className="text-xs text-dim">Macros: USDA FoodData Central, raw weights. Weigh food before cooking. General guidance, not medical advice.</p>
        </div>
      </div>
      <MealSwap m={swapping} onClose={() => setSwapping(null)} />
      <AddFood open={sheet === 'add'} onClose={() => setSheet(null)} />
      <Sheet open={sheet === 'body'} onClose={() => setSheet(null)} title="Body and diet"><BodyForm key={sheet} cta="Save and replan" onDone={() => setSheet(null)} /></Sheet>
      <Sheet open={sheet === 'shop'} onClose={() => setSheet(null)} title={`Shopping, ${pretty(day)} to ${pretty(addDays(day, 6))}`}>
        <ul>{shop.map((l) => <li key={l.food} className="flex min-h-11 items-center justify-between border-b border-hair"><span>{itemText({ food: l.food, g: l.g })}</span><span className="num text-dim">{rs(l.rs)}</span></li>)}</ul>
        <p className="mt-3 flex justify-between font-semibold"><span>About</span><span className="num">{rs(shop.reduce((n, l) => n + l.rs, 0))}</span></p>
        <p className="mt-1 text-sm text-dim">Exact amounts used. Packs are bigger, and salt and spices are not counted.</p>
        <button type="button" className="btn mt-4 w-full" onClick={() => { if (navigator.share) void navigator.share({ title: 'FORGE shopping list', text: shopText }).catch(() => undefined); else void navigator.clipboard?.writeText(shopText); }}><Icon name="share" />Share list</button>
      </Sheet>
      <Sheet open={sheet === 'prices'} onClose={() => setSheet(null)} title="Food prices">
        <p className="text-sm text-dim">Starting prices from the sources shown. Shops and cities differ, so type what you pay and the plan follows.</p>
        <ul className="mt-2">{FOODS.map((f) => <PriceRow key={f.id} id={f.id} />)}</ul>
      </Sheet>
    </div>
  );
}
