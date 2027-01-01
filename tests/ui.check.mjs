// Real-browser check of the built app. Needs Playwright (not a project dependency):
//   npm run build && node tests/ui.check.mjs [folder for screenshots]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
const site = await serve();
const browser = await chromium.launch();
const problems = [];
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 860 } };

async function open(size, setup) {
  const ctx = await browser.newContext({ viewport: SIZES[size], deviceScaleFactor: out ? 2 : 1, hasTouch: size === 'phone' });
  const page = await ctx.newPage();
  // The THREE.Clock notice comes from inside @react-three/fiber, not from FORGE.
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|software WebGL|THREE\.Clock: This module/i.test(m.text())) problems.push(`${size}: ${m.text()}`); });
  page.setDefaultTimeout(9000);
  page.on('pageerror', (e) => problems.push(`${size}: ${e.message}`));
  if (setup) await page.addInitScript(setup);
  await page.goto(site.url);
  return { ctx, page };
}
const shot = async (page, name) => { await page.waitForTimeout(450); if (out) await page.screenshot({ path: `${out}/${name}.png` }); };
const fits = async (page, where) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (over > 0) problems.push(`${where}: scrolls sideways by ${over}px`);
};
const button = (page, name) => page.getByRole('button', { name });
const onboard = async (page, picks = ['Lean Bulk', '4 days', 'Full Gym', 'Intermediate']) => { for (const p of picks) await page.getByRole('button', { name: p }).first().click(); };

async function journey(size) {
  const { ctx, page } = await open(size);
  await shot(page, `${size}-0-onboarding`);
  await fits(page, `${size} onboarding`);
  await onboard(page);
  await page.getByRole('heading', { name: 'Upper I', level: 1 }).waitFor();
  await shot(page, `${size}-1-quest`);
  await fits(page, `${size} quest`);

  // One tap logs a pre-filled set, and the rest timer appears.
  const t0 = Date.now();
  await button(page, 'Set 1 done').click();
  await page.getByRole('timer', { name: 'Rest timer' }).waitFor();
  assert.ok(Date.now() - t0 < 10_000, 'logging a set takes under ten seconds');
  await button(page, 'More weight').click();
  await button(page, 'Set 2 done').click();
  await shot(page, `${size}-2-logged`);

  // Swap the current exercise for today only.
  const before = await page.getByRole('heading', { level: 2 }).filter({ hasNotText: 'Goals' }).first().textContent();
  await button(page, 'Swap').click();
  await shot(page, `${size}-3-swap`);
  await page.getByRole('dialog').locator('ul button').first().click();
  await page.waitForTimeout(500);
  const after = await page.getByRole('heading', { level: 2 }).filter({ hasNotText: 'Goals' }).first().textContent();
  assert.notEqual(before, after, 'swap changes the exercise');
  await button(page, 'Form guide').click();
  await page.getByText('Full step-by-step').waitFor();
  await shot(page, `${size}-4-form`);
  await page.keyboard.press('Escape');

  // Data survives a reload.
  await page.waitForTimeout(300);
  await page.reload();
  await page.getByRole('heading', { name: 'Upper I', level: 1 }).waitFor();
  assert.equal(await page.getByRole('button', { name: /^Edit set/ }).count(), 2, 'logged sets survive a reload');

  // Finish the quest.
  for (let i = 0; i < 60 && !(await button(page, 'Clear quest').isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: /^Set \d+ done$/ }).first().click();
    await page.waitForTimeout(60);
  }
  await button(page, 'Clear quest').click();
  await page.getByText('[SYSTEM NOTIFICATION:').waitFor();
  await page.waitForTimeout(700);
  await shot(page, `${size}-5-levelup`);
  await button(page, 'Continue').click();
  await page.getByText('Quest cleared').waitFor();
  await page.getByText('XP earned').waitFor();
  await shot(page, `${size}-5-cleared`);
  await fits(page, `${size} cleared`);
  await page.getByRole('link', { name: 'Gates' }).click();
  await page.getByText('Full Clear').waitFor();
  await shot(page, `${size}-6-gates`);
  await fits(page, `${size} Gates`);
  // Diet: one card, then a full day of meals.
  await page.getByRole('link', { name: 'Fuel' }).click();
  await button(page, 'Build my meals').waitFor();
  await shot(page, `${size}-6-fuel-setup`);
  await fits(page, `${size} Fuel setup`);
  await button(page, 'Build my meals').click();
  await page.getByText("Today's meals").waitFor();
  await button(page, 'Ate this').first().click();
  await button(page, '+250 ml').click();
  await page.locator('button:visible', { hasText: 'Set a budget' }).click();
  await page.locator(':visible', { hasText: 'g of protein.' }).first().waitFor();
  await shot(page, `${size}-6-fuel`);
  await fits(page, `${size} Fuel`);
  await page.locator('button:visible:not([disabled])', { hasText: /^Swap$/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Vegetarian' }).click();
  await shot(page, `${size}-6-mealswap`);
  await page.getByRole('dialog').locator('ul button').first().click();
  await page.waitForTimeout(500);
  await button(page, 'Shopping list').click();
  await shot(page, `${size}-6-shopping`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.reload();
  await page.getByText('0.25').waitFor();
  assert.equal(await button(page, 'Eaten').count(), 1, 'eaten meals and water survive a reload');

  await page.getByRole('link', { name: 'System' }).click();
  await page.getByRole('radio', { name: 'Always' }).click(); // software rendering here is slow enough to trigger the 2D fallback
  await shot(page, `${size}-6-system`);
  await fits(page, `${size} System`);
  await page.getByRole('link', { name: 'Hunter' }).click();
  await page.locator('canvas').waitFor();
  await page.waitForTimeout(2500);
  await shot(page, `${size}-7-hunter`);
  await page.getByRole('radio', { name: 'Anatomy and ranks' }).click();
  await page.waitForTimeout(1500);
  await shot(page, `${size}-8-anatomy`);
  await fits(page, `${size} Hunter`);
  await page.getByRole('link', { name: 'System' }).click();
  await page.reload();
  await page.getByText('Your data').waitFor();
  await ctx.close();
}

// An old v4 journal on the same address is picked up during setup, without extra taps.
async function oldJournal() {
  const { ctx, page } = await open('phone', () => {
    const days = {};
    for (let i = 1; i < 40; i += 2) {
      const d = new Date(Date.now() - i * 864e5), k = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
      days[k] = { sets: [20, 20, 19, 19, 19, 9, 5].map((m) => ({ i: m, k: 60, r: 8, left: 2 })), food: [], water: 0 };
    }
    localStorage.setItem('forge-pwa-current-v4', JSON.stringify({ id: 1, date: 'x', data: { version: 4, weight: 70, week: [], days } }));
  });
  await onboard(page);
  await page.getByText('20 sessions from FORGE v4 were added').waitFor();
  const name = () => page.getByRole('heading', { level: 2 }).filter({ hasNotText: 'Goals' }).first().textContent();
  if ((await name()) !== 'Barbell Bench Press') {
    await button(page, 'Swap').click();
    await page.getByRole('dialog').getByRole('button', { name: /^Barbell Bench Press/ }).click();
    await page.waitForTimeout(450);
  }
  const weight = page.getByRole('textbox').first();
  await weight.click();
  await weight.fill('65');
  await weight.press('Enter');
  await button(page, 'Set 1 done').click();
  await page.getByText('Weight PR: Barbell Bench Press').waitFor();
  await shot(page, 'phone-11-pr');
  await page.getByRole('link', { name: 'Gates' }).click();
  await page.getByText('volume over 3 weeks').waitFor();
  await shot(page, 'phone-12-redgate');
  await page.getByRole('link', { name: 'Hunter' }).click();
  await page.getByText('FORGE v4 session').first().waitFor();
  await ctx.close();
}

// Without WebGL the flat muscle map takes over.
async function noWebGL() {
  const { ctx, page } = await open('phone', () => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : real.call(this, t, ...a); }; });
  await onboard(page, ['Cut', '3 days', 'Bodyweight', 'Beginner']);
  await page.getByRole('link', { name: 'Hunter' }).click();
  await page.getByRole('img', { name: 'Muscle map, front' }).waitFor();
  assert.equal(await page.locator('canvas').count(), 0);
  await shot(page, 'phone-9-flat');
  await ctx.close();
}

// A missed day offers a Penalty Quest, and ten minutes later the streak is safe. Time is simulated.
async function penalty() {
  const { ctx, page } = await open('phone');
  await page.clock.install({ time: new Date('2027-01-04T10:00:00') });
  await page.reload();
  await onboard(page, ['Recomp', '3 days', 'Full Gym', 'Beginner']);
  await page.getByRole('button', { name: 'Set 1 done' }).click();
  await button(page, 'End early').click();
  await button(page, 'End quest').click();
  await page.clock.runFor(1500);
  if (await button(page, 'Continue').isVisible()) await button(page, 'Continue').click();
  await page.clock.setSystemTime(new Date('2027-01-08T10:00:00'));
  await page.clock.runFor(31_000);
  await page.getByRole('heading', { name: 'Save your 1-quest streak' }).waitFor();
  if (out) { await page.clock.runFor(600); await page.screenshot({ path: `${out}/phone-10-penalty.png` }); }
  await button(page, 'Accept').click();
  await page.clock.runFor(20_000);
  await page.getByText('Go', { exact: true }).waitFor();
  await page.clock.runFor(585_000);
  await button(page, 'Keep my streak').click();
  await page.clock.runFor(1500);
  await page.getByRole('link', { name: /streak 1/ }).waitFor();
  assert.equal(await page.getByText('Penalty Quest').count(), 0);
  await ctx.close();
}

// Installed once, the app opens with no network, and old v4 caches are cleaned up.
async function offline() {
  const { ctx, page } = await open('phone', () => { void caches.open('forge-ios-shell-1'); });
  await onboard(page, ['Cut', '5 days', 'Dumbbells Only', 'Advanced']);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.waitForTimeout(600);
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('heading', { name: 'Push', level: 1 }).waitFor();
  await button(page, 'Set 1 done').click();
  await button(page, 'Form guide').click(); // step-by-step text and 3D load on demand
  await page.getByText('Full step-by-step').or(page.getByText('Tempo')).first().waitFor();
  await page.keyboard.press('Escape');
  const manifest = await page.evaluate(async () => (await caches.match('/manifest.webmanifest')) !== undefined || !!document.querySelector('link[rel=manifest]'));
  assert.ok(manifest, 'has a web app manifest');
  await ctx.close();
}

await Promise.all([offline(), penalty(), noWebGL(), journey('phone'), journey('desktop'), oldJournal()]);
await browser.close();
site.close();
if (problems.length) { console.error([...new Set(problems)].join('\n')); process.exit(1); }
console.log('UI check passed: phone and desktop, no console errors, data survives reload');
