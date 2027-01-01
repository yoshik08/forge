import { useMemo, useState } from 'react';
import { addDays, pretty } from '../engine/dates';
import { cheapestDay, costOf, DIET_NAME, FILTER_NAME, findMeal, FOODS, getFood, itemText, macrosOf, mealSwaps, priceOf, proteinPrices, shoppingList, slotName, type DietType, type MealFilter, type PlannedMeal } from '../engine/diet';
import type { BodyStats } from '../engine/types';
import { buzz } from '../lib/feedback';
import { useToday } from '../lib/hooks';
import { eatenOf, fullBody, targetsOf, useForge, type FuelDay } from '../store/store';
import { Icon } from '../ui/icons';
import { Bar, Section, Segmented, Sheet, Stepper, cx } from '../ui/kit';

const rs = (n: number) => `₹${Math.round(n).toLocaleString()}`;
const DIETS: [DietType, string][] = [['veg', DIET_NAME.veg], ['egg', DIET_NAME.egg], ['omni', DIET_NAME.omni]];
const NOTE = {
  minor: 'You are under 18, so this plans at maintenance instead of a deficit. Talk to a doctor or dietitian before cutting.',
  underweight: 'Your weight is already low for your height, so this plans at maintenance instead of a deficit.',
  floor: 'This is as low as a cut should go.',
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
        <Stepper size="sm" label="Weight" unit="kg" value={b.kg} step={0.5} min={30} max={250} onChange={(kg) => put({ kg })} />
        <Stepper size="sm" label="Height" unit="cm" value={b.cm} step={1} min={120} max={220} onChange={(cm) => put({ cm })} />
        <Stepper size="sm" label="Age" unit="years" value={b.age} step={1} min={13} max={90} onChange={(age) => put({ age: Math.round(age) })} />
      </div>
      <div className="mt-5"><Segmented label="Diet" value={type} onChange={setType} options={DIETS} /></div>
      <button type="button" className="btn btn-go mt-5 min-h-14 w-full text-lg" onClick={() => { useForge.setState((x) => ({ fuel: { ...x.fuel, type } })); s.setBody(b); s.setFuel({}); if (s.body.sex !== b.sex) s.patchSettings({ build: b.sex }); buzz(); onDone(); }}>{cta}</button>
    </div>
  );
}

function Energy({ d, water }: { d: FuelDay; water: number }) {
  const e = eatenOf(d), add = useForge((s) => s.addWater);
  const rows = [['Protein', e.p, d.target.p, '#fff'], ['Carbs', e.c, d.target.c, '#fff'], ['Fat', e.f, d.target.f, '#fff']] as const;
  return (
    <Section>
      <div className="flex items-baseline justify-between gap-3">
        <p><span className="figure text-[3.4rem]">{Math.round(e.k).toLocaleString()}</span><span className="num text-dim"> / {d.target.k.toLocaleString()} kcal{d.training ? ', training day' : ', rest day'}</span></p>
              </div>
      <div className="mt-3"><Bar value={e.k} max={d.target.k} label="Calories" height={4} /></div>
      <div className="mt-4 grid grid-cols-3 gap-4">
        {rows.map(([k, v, t, c]) => <div key={k}><p className="text-sm text-dim">{k}</p><p className="num mb-1.5"><span className="text-lg font-semibold">{Math.round(v)}</span><span className="text-sm text-dim">/{t} g</span></p><Bar value={v} max={t} color={c} label={k} height={5} /></div>)}
      </div>
      <div className="mt-5 flex items-center gap-2 border-t border-line pt-4">
                <div className="min-w-0 flex-1"><p className="num mb-1 text-sm">{(d.water / 1000).toFixed(2)}<span className="text-dim"> / {(water / 1000).toFixed(1)} L water</span></p><Bar value={d.water} max={water} label="Water" height={5} /></div>
        {d.water > 0 && <button type="button" className="btn btn-bare px-2.5" aria-label="Remove 250 ml" onClick={() => add(-250)}><Icon name="minus" size={18} /></button>}
        <button type="button" className="btn px-3" onClick={() => { add(250); buzz(); }}>+250 ml</button>
      </div>
    </Section>
  );
}

function Budget({ d, onPrices }: { d: FuelDay; onPrices: () => void }) {
  const s = useForge(), { budget, perWeek, type, prices } = s.fuel, by = perWeek ? 7 : 1;
  const low = useMemo(() => cheapestDay({ target: d.target, diet: type ?? 'veg', prices }), [d.target, type, prices]);
  const cost = d.meals.reduce((n, m) => n + costOf(m.items, prices), 0), floor = Math.ceil(low.cost);
  const best = proteinPrices(type ?? 'veg', prices).slice(0, 5), worst = best.at(-1)!.rs;
  const short = budget !== null && budget < floor;
  return (
    <Section title="Budget">
      {budget === null ? (
        <>
          <p>Set what you can spend, and the meals change to reach your protein for the least money.</p>
          <p className="mt-1 text-sm text-dim">Today's plan costs about {rs(cost)}. The least that reaches your targets is {rs(floor)}.</p>
          <button type="button" className="btn btn-go mt-4 w-full" onClick={() => s.setFuel({ budget: Math.ceil((floor * 1.35) / 10) * 10 })}>Set a budget</button>
        </>
      ) : (
        <>
          <div className="flex items-start gap-4">
            <div className="w-44 shrink-0"><Stepper size="sm" label="Budget" unit={`rupees a ${perWeek ? 'week' : 'day'}`} value={Math.round(budget * by)} step={perWeek ? 50 : 10} min={10} max={20000} onChange={(n) => s.setFuel({ budget: n / by })} /></div>
            <div className="min-w-0 flex-1 pt-2">
              <Segmented label="Budget period" value={perWeek ? 'week' : 'day'} onChange={(v) => s.setFuel({ perWeek: v === 'week' })} options={[['day', 'Day'], ['week', 'Week']]} />
              {short ? <p className="mt-3 text-sm text-bad">Too low for your targets. They need at least {rs(floor * by)}.</p>
                : <p className="mt-3 text-sm">Today costs <span className="num font-semibold text-ink">{rs(cost)}</span> and gives <span className="num font-semibold text-ink">{Math.round(d.meals.reduce((n, m) => n + macrosOf(m.items).p, 0))}</span> g of protein.</p>}
            </div>
          </div>
          {short && <button type="button" className="btn btn-bad mt-4 w-full" onClick={() => s.setFuel({ budget: floor })}>Use {rs(floor * by)}</button>}
        </>
      )}
      <details className="mt-3 border-t border-line pt-1"><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Cheapest protein, per 10 g</summary>
      <ul className="space-y-1.5 pb-2">
        {best.map(({ food, rs: n }) => <li key={food.id} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-3 text-sm"><span>{food.name}</span><span className="h-1.5 bg-white/70 rounded-full" style={{ width: `${Math.max(6, (n / worst) * 100)}%` }} /><span className="num text-right">₹{n.toFixed(1)}</span></li>)}
      </ul></details>
      <div className="mt-1 flex flex-wrap gap-x-2"><button type="button" className="btn btn-bare -ml-4 text-sm text-ink" onClick={onPrices}>Edit prices</button>{budget !== null && <button type="button" className="btn btn-bare text-sm text-dim" onClick={() => s.setFuel({ budget: null })}>Remove limit</button>}</div>
    </Section>
  );
}

function MealCard({ m, d, next, onSwap }: { m: PlannedMeal; d: FuelDay; next: boolean; onSwap: () => void }) {
  const toggle = useForge((s) => s.toggleEaten), prices = useForge((s) => s.fuel.prices);
  const meal = findMeal(m.meal), t = macrosOf(m.items), ate = d.eaten.includes(m.slot);
  if (!meal) return null;
  return (
    <article className={cx('border-b border-line py-4 first:pt-0 last:border-0 last:pb-0', ate && 'text-dim')}>
      <div className="flex items-baseline justify-between gap-3 text-sm"><p className="text-dim">{slotName(m.slot, d.training)}</p><p className="num text-dim">{meal.mins} min, {rs(costOf(m.items, prices))}</p></div>
      <h3 className="text-lg font-semibold">{meal.name}</h3>
      <p className="num mt-0.5 text-sm text-dim">{Math.round(t.k)} kcal, P {Math.round(t.p)}, C {Math.round(t.c)}, F {Math.round(t.f)}</p>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">{m.items.map((i) => <li key={i.food}>{itemText(i)}</li>)}</ul>
      <details className="mt-1"><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-dim">How to make it</summary>
        {meal.ahead && <p className="mb-1 text-sm text-ink-2">{meal.ahead}</p>}
        <ol className="list-decimal space-y-1 pl-5 text-sm">{meal.steps.map((x) => <li key={x}>{x}</li>)}</ol>
      </details>
      <div className="mt-2 flex gap-2">
        <button type="button" className={cx('btn flex-[1.6]', ate ? 'text-good' : next && 'btn-go')} aria-pressed={ate} onClick={() => { toggle(m.slot); if (!ate) buzz(16); }}>{ate && <Icon name="check" size={18} />}{ate ? 'Eaten' : 'Ate this'}</button>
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
      <ul>
        {list.map((o) => { const x = findMeal(o.meal)!, t = macrosOf(o.items); return (
          <li key={o.meal}><button type="button" className="row flex min-h-16 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => { swap(o); buzz(); onClose(); }}>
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
    <li className="border-b border-line py-2.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`price-${id}`} className="font-semibold">{f.name}</label>
        <span className="flex items-center gap-1.5">₹<input id={`price-${id}`} inputMode="decimal" className="num h-11 w-20 border border-line bg-white/5 px-2 text-right focus:border-white focus:outline-none" value={draft ?? String(Math.round((priceOf(id, prices) / by) * 100) / 100)} onFocus={(e) => { setDraft(e.target.value); e.target.select(); }} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /><span className="w-12 text-sm text-dim">{egg ? 'an egg' : f.unit === 'ml' ? 'a litre' : 'a kg'}</span></span>
      </div>
      <p className="text-xs text-dim">{mine !== undefined ? <>Your price. <button type="button" className="min-h-8 font-semibold text-ink" onClick={() => set(id, null)}>Use {rs(f.rs / by)} again</button></> : <>{f.src}, {f.date}</>}</p>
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

export function FoodPage() {
  const s = useForge(), day = useToday();
  const t = useMemo(() => targetsOf(s), [s.body, s.profile]); // eslint-disable-line
  const [sheet, setSheet] = useState<'body' | 'shop' | 'prices' | 'add' | null>(null), [swapping, setSwapping] = useState<PlannedMeal | null>(null);
  const d = s.fuel.days[day];
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => s.fuel.days[addDays(day, i)]).filter((x): x is FuelDay => !!x), [s.fuel.days, day]);
  const shop = useMemo(() => shoppingList(week.map((x) => ({ meals: x.meals, macros: x.target, cost: 0 })), s.fuel.prices), [week, s.fuel.prices]);
  if (!t || !s.fuel.type || !d || !fullBody(s.body)) return (
    <div className="mx-auto max-w-xl">
      <header className="mb-8"><h1 className="text-[2.1rem] lg:text-5xl">Food</h1><p className="mt-2 text-dim">Asked once. Your calories depend on these.</p></header>
      <BodyForm cta="Plan my meals" onDone={() => scrollTo(0, 0)} />
    </div>
  );
  const done = d.eaten.length === d.meals.length, shopText = shop.map((l) => itemText({ food: l.food, g: l.g })).join('\n');
  return (
    <div>
      <header className="mb-6 flex items-end justify-between gap-3">
        <h1 className="text-[2.1rem] lg:text-5xl">Food</h1>
        <button type="button" className="btn btn-bare -mr-4 text-sm text-dim" onClick={() => setSheet('body')}>{s.body.kg} kg, {DIET_NAME[s.fuel.type].toLowerCase()}</button>
      </header>
      {t.note && <p className="mb-6 text-sm text-warn">{NOTE[t.note]}</p>}
      <div className="grid gap-12 lg:gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        <div className="space-y-12"><Energy d={d} water={t.water} /><Budget d={d} onPrices={() => setSheet('prices')} /></div>
        <div className="space-y-12">
          <Section title="Today's meals">
{done && <p className="mb-3 text-good">All eaten.</p>}
            {d.meals.map((m) => <MealCard key={m.slot} m={m} d={d} next={m === d.meals.find((x) => !d.eaten.includes(x.slot))} onSwap={() => setSwapping(m)} />)}
            {d.extra.length > 0 && <ul className="mt-4 border-t border-line pt-3 text-sm">{d.extra.map((x, i) => <li key={i} className="flex min-h-11 items-center justify-between"><span>{itemText(x)}</span><button type="button" className="btn btn-bare px-3" aria-label={`Remove ${itemText(x)}`} onClick={() => s.removeFood(i)}><Icon name="close" size={16} /></button></li>)}</ul>}
            <button type="button" className="btn mt-4 w-full" onClick={() => setSheet('add')}><Icon name="plus" size={18} />Add something else</button>
          </Section>
          <button type="button" className="btn min-h-14 w-full justify-between" onClick={() => setSheet('shop')}><span>Shopping list, 7 days</span><span className="num text-dim">{rs(shop.reduce((n, l) => n + l.rs, 0))}</span></button>
          <p className="text-xs text-dim">Macros: USDA FoodData Central, raw weights. Weigh food before cooking. General guidance, not medical advice.</p>
        </div>
      </div>
      <MealSwap m={swapping} onClose={() => setSwapping(null)} />
      <AddFood open={sheet === 'add'} onClose={() => setSheet(null)} />
      <Sheet open={sheet === 'body'} onClose={() => setSheet(null)} title="Body and diet"><BodyForm key={sheet} cta="Save and replan" onDone={() => setSheet(null)} /></Sheet>
      <Sheet open={sheet === 'shop'} onClose={() => setSheet(null)} title={`Shopping, ${pretty(day)} to ${pretty(addDays(day, 6))}`}>
        <ul>{shop.map((l) => <li key={l.food} className="flex min-h-11 items-center justify-between border-b border-line"><span>{itemText({ food: l.food, g: l.g })}</span><span className="num text-dim">{rs(l.rs)}</span></li>)}</ul>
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
