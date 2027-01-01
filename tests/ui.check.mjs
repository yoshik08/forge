// Real-browser check of the built app. Needs Playwright (not a project dependency):
//   npm run build && node tests/ui.check.mjs [folder for screenshots]
// Each scenario is independent, so they all run at once.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
const site = await serve(), browser = await chromium.launch(), problems = [];
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 860 } };

async function open(size, setup) {
  const ctx = await browser.newContext({ viewport: SIZES[size], deviceScaleFactor: out ? 2 : 1, hasTouch: size === 'phone' }), page = await ctx.newPage();
  page.setDefaultTimeout(15_000);
  // The THREE.Clock notice comes from inside @react-three/fiber, not from this app.
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|software WebGL|THREE\.Clock: This module/i.test(m.text())) problems.push(`${size}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`${size}: ${e.message}`));
  if (setup) await page.addInitScript(setup);
  await page.goto(site.url);
  return { ctx, page };
}
const shot = async (page, name) => { await page.waitForTimeout(350); if (out) await page.screenshot({ path: `${out}/${name}.png` }); };
const fits = async (page, where) => { const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) problems.push(`${where}: scrolls sideways by ${over}px`); };
const button = (page, name) => page.getByRole('button', { name }), tab = (page, name) => page.getByRole('link', { name, exact: true }).click();
const onboard = async (page, picks = ['Lean bulk', '4 days', 'Full gym', 'One to three years']) => { for (const p of picks) await button(page, p).first().click(); };
/** OLED means black: every large surface on screen must be exactly #000. */
const black = async (page, where) => {
  const bad = await page.evaluate(() => [...document.querySelectorAll('html, body, main, nav, section, dialog[open], header')].map((e) => [e.tagName, getComputedStyle(e).backgroundColor]).filter(([, c]) => !['rgb(0, 0, 0)', 'rgba(0, 0, 0, 0)'].includes(c)));
  if (bad.length) problems.push(`${where}: not black ${JSON.stringify(bad)}`);
};

async function journey(size) {
  const { ctx, page } = await open(size);
  await shot(page, `${size}-0-start`);
  await fits(page, `${size} start`);
  await onboard(page);
  await page.getByRole('heading', { name: 'Upper I', level: 1 }).waitFor();
  await shot(page, `${size}-1-train`);
  await black(page, `${size} train`);
  await button(page, /^Log set 1/).click();
  await page.getByRole('timer', { name: 'Rest timer' }).waitFor();
  await button(page, 'More weight').click();
  await button(page, /^Log set 2/).click();
  await shot(page, `${size}-2-logged`);
  await fits(page, `${size} train`);
  const name = () => page.getByRole('heading', { level: 2 }).first().textContent(), before = await name();
  await button(page, 'Swap').click();
  await shot(page, `${size}-3-swap`);
  await black(page, `${size} swap`);
  await page.getByRole('dialog').locator('ul button').first().click();
  await page.waitForTimeout(200);
  assert.notEqual(await name(), before, 'swap changes the exercise');
  await button(page, 'Form guide').click();
  await page.getByText('Full step-by-step').waitFor();
  await page.waitForTimeout(1200);
  await shot(page, `${size}-4-form`);
  await page.keyboard.press('Escape');
  await page.reload();
  await button(page, /^Edit set/).first().waitFor();
  assert.equal(await button(page, /^Edit set/).count(), 2, 'logged sets survive a reload');
  for (let i = 0; i < 60 && !(await button(page, 'Finish workout').isVisible()); i++) { await button(page, /^Log set/).click(); await page.waitForTimeout(25); }
  await button(page, 'Finish workout').click();
  await page.getByRole('heading', { name: 'Upper I, done.' }).waitFor();
  await shot(page, `${size}-5-done`);
  await tab(page, 'Progress');
  await page.getByText('Ready', { exact: true }).waitFor();
  await page.waitForTimeout(1800);
  await shot(page, `${size}-6-progress`);
  await fits(page, `${size} progress`);
  await black(page, `${size} progress`);
  await ctx.close();
}

async function food(size) {
  const { ctx, page } = await open(size);
  await onboard(page);
  await tab(page, 'Food');
  await button(page, 'Plan my meals').waitFor();
  await shot(page, `${size}-7-food-start`);
  await button(page, 'Plan my meals').click();
  await page.getByText("Today's meals").waitFor();
  await button(page, 'Ate this').first().click();
  await button(page, '+250 ml').click();
  await button(page, 'Set a budget').click();
  await page.getByText('g of protein.').waitFor();
  await shot(page, `${size}-8-food`);
  await fits(page, `${size} food`);
  await black(page, `${size} food`);
  await page.locator('article button:not([disabled])', { hasText: /^Swap$/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Vegetarian' }).click();
  await page.getByRole('dialog').locator('ul button').first().click();
  await button(page, 'Shopping list').click();
  await page.getByRole('dialog').getByText('About').waitFor();
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByText('0.25').waitFor();
  assert.equal(await button(page, 'Eaten').count(), 1, 'eaten meals and water survive a reload');
  await tab(page, 'Settings');
  await shot(page, `${size}-9-settings`);
  await fits(page, `${size} settings`);
  await ctx.close();
}

// Add a PR from Progress, see it change today's weight, then beat it.
async function addPr() {
  const { ctx, page } = await open('phone');
  await onboard(page);
  await tab(page, 'Progress');
  await button(page, 'Add a PR').click();
  await page.getByRole('searchbox').fill('bench barbell chest');
  await shot(page, 'phone-10-pr-search');
  await page.getByRole('dialog').getByRole('button', { name: /^Barbell Bench Press/ }).click();
  const box = page.getByRole('dialog').getByRole('textbox');
  await box.first().fill('100');
  await box.nth(1).fill('5');
  await box.nth(1).press('Enter');
  await shot(page, 'phone-11-pr');
  await button(page, 'Save PR').click();
  await button(page, 'Barbell Bench Press, 100 × 5').waitFor();
  await page.waitForTimeout(900);
  await shot(page, 'phone-12-pr-list');
  await page.reload();
  await button(page, 'Barbell Bench Press, 100 × 5').waitFor();
  await tab(page, 'Train');
  // Plans differ every time, so use whichever lift is up first.
  await button(page, 'Add PR').click();
  await box.first().fill('100');
  await box.nth(1).fill('5');
  await box.nth(1).press('Enter');
  await button(page, 'Save PR').click();
  await page.getByText('From your PR, 100 kg × 5.').waitFor();
  const weight = page.getByRole('textbox').first();
  assert.ok(Number(await weight.inputValue()) >= 50, 'starting weight follows the PR');
  await button(page, /^Log set 1/).click();
  await page.waitForTimeout(150);
  assert.equal(await page.getByText('New PR').count(), 0, 'a normal set is not a record');
  await weight.fill('105');
  await weight.press('Enter');
  await button(page, /^Log set 2/).click();
  await page.getByText('New PR: 105 kg, up from 100').waitFor();
  await shot(page, 'phone-13-new-pr');
  await ctx.close();
}

// Data saved by the version with ranks and gates still opens, and nothing logged is lost.
async function upgrade() {
  const { ctx, page } = await open('phone');
  await onboard(page);
  await button(page, /^Log set 1/).click();
  await page.waitForTimeout(400);
  await page.evaluate(() => new Promise((done, fail) => {
    const r = indexedDB.open('keyval-store');
    r.onerror = fail;
    r.onsuccess = () => {
      const store = r.result.transaction('keyval', 'readwrite').objectStore('keyval'), g = store.get('forge-v5');
      g.onsuccess = () => {
        const j = JSON.parse(g.result), s = j.state, at = Date.now() - 2 * 864e5;
        delete s.bests;
        Object.assign(s, { streak: { count: 3, best: 3, settled: '2027-01-01', bank: 0, pending: '2026-12-30' }, gates: [{ id: 'w', kind: 'weekly' }], auras: ['ember'], aura: 'ember', titles: ['Iron Will'], title: 'Iron Will', penaltyAt: null, v4: null, v4Note: 'x' });
        s.settings.scanlines = true;
        const day = new Date(at), date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
        s.history = [{ id: 'old', date, name: 'Old push', n: 0, kind: 'quest', finishedAt: at, xp: { total: 300 }, prs: [{ ex: 'Barbell_Squat', kind: 'volume', text: 'Most work' }], items: [{ key: 'a', ex: 'Barbell_Squat', count: 1, target: { kg: 80, reps: [5], why: '', fresh: false }, sets: [{ ex: 'Barbell_Squat', kg: 80, reps: 5, at }] }] }, { id: 'pen', date, name: 'Penalty Quest', n: -1, kind: 'penalty', items: [], finishedAt: at, xp: { total: 40 } }];
        store.put(JSON.stringify(j), 'forge-v5').onsuccess = () => done();
      };
    };
  }));
  await page.reload();
  await button(page, /^Edit set 1/).waitFor();
  await tab(page, 'Progress');
  await page.getByText('Old push').waitFor();
  assert.equal(await page.getByText('Penalty Quest').count(), 0);
  await button(page, 'Barbell Back Squat, 80 × 5').waitFor();
  await ctx.close();
}

async function noWebGL() {
  const { ctx, page } = await open('phone', () => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : real.call(this, t, ...a); }; });
  await onboard(page, ['Cut', '3 days', 'Bodyweight', 'Under a year']);
  await tab(page, 'Progress');
  await page.getByRole('img', { name: 'Muscle map, front' }).waitFor();
  await button(page, 'See back').click();
  await page.getByRole('img', { name: 'Muscle map, back' }).waitFor();
  assert.equal(await page.locator('canvas').count(), 0);
  await ctx.close();
}

async function offline() {
  const { ctx, page } = await open('phone');
  await onboard(page, ['Cut', '5 days', 'Dumbbells', 'Over three years']);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(600);
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('heading', { name: 'Push', level: 1 }).waitFor();
  await button(page, /^Log set 1/).click();
  await tab(page, 'Progress');
  await page.getByText('Ready', { exact: true }).waitFor();
  await ctx.close();
}

const only = process.env.ONLY;
const run = { phone: () => journey('phone'), desktop: () => journey('desktop'), 'food phone': () => food('phone'), 'food desktop': () => food('desktop'), addPr, upgrade, noWebGL, offline };
await Promise.all(Object.entries(run).filter(([n]) => !only || n === only).map(([n, f]) => f().catch((e) => problems.push(`${n}: ${e.message.split('\n').slice(0, 4).join(' ')}`))));
await browser.close();
site.close();
if (problems.length) { console.error([...new Set(problems)].join('\n')); process.exit(1); }
console.log('UI check passed: phone and desktop, no console errors, data survives reload and upgrade');
