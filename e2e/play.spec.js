import { test, expect } from '@playwright/test';
import { watchErrors, playToEnd, tabKey } from './helpers.js';

const NUMS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

test('Hand Cricket with the mouse: toss, both innings, a result, and every seal fits', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await page.getByRole('button', { name: /Hand Cricket/ }).click();
  await expect(page.getByRole('heading', { name: 'Hand Cricket' })).toBeVisible();
  await page.getByRole('button', { name: /^Odd/ }).click();
  await playToEnd(page, page, { use: 'mouse', pick: (i) => ({ label: NUMS[(i * 7) % 10] }) });
  await expect(page.locator('.end-title')).toHaveText(/win|tie/i);
  await page.getByText('Check the seals').click();
  await expect(page.locator('.seals-sum')).toHaveText(/All \d+ seals fit their moves/);
  // what it expected was shown, after the moves only
  await expect(page.getByRole('heading', { name: 'What I expected' })).toBeVisible();
  errors.check();
});

test('Stone Paper Scissors with the keyboard only', async ({ page, browserName }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  // Tab to the third game and press Enter
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press(tabKey(browserName));
    const name = await page.evaluate(() => document.activeElement?.textContent || '');
    if (name.startsWith('Stone Paper Scissors')) break;
  }
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Stone Paper Scissors' })).toBeVisible();
  // "First to 5" has the focus
  await expect(page.getByRole('button', { name: 'First to 5' })).toBeFocused();
  await page.keyboard.press(`Shift+${tabKey(browserName)}`);
  await page.keyboard.press('Enter'); // First to 3
  await expect(page.getByText('First to 3', { exact: true })).toBeVisible();
  const rounds = await playToEnd(page, page, { use: 'keyboard', pick: (i) => ({ key: String((i % 3) + 1) }) });
  expect(rounds).toBeGreaterThanOrEqual(3);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeFocused();
  // results are announced
  await expect(page.locator('[role="status"]').first()).toHaveText(/(You win|The computer wins), \d+ to \d+\./);
  errors.check();
});

test('Snake Water Gun: S, W and G keys, Forget me, and the mode switch by arrow keys', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?play=swg');
  await page.getByRole('button', { name: 'First to 3' }).click();
  await playToEnd(page, page, { use: 'keyboard', pick: (i) => ({ key: 'swg'[i % 3] }) });
  await page.getByText('More', { exact: true }).click();
  await expect(page.locator('.more-menu')).toContainText('stays in this browser');
  await page.getByRole('button', { name: 'Forget me' }).click();
  await expect(page.locator('.status')).toHaveText(/forgot everything/);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('hand-games:readers')).length)).toBe(0);
  const tap = page.getByRole('radio', { name: 'Tap' });
  await tap.focus();
  await page.keyboard.press('ArrowLeft');
  // the one left of Tap: Say where the browser can listen, else Show
  const left = (await page.getByRole('radio', { name: 'Say' }).count()) ? 'Say' : 'Show';
  await expect(page.getByRole('radio', { name: left })).toBeChecked();
  await expect(page.getByRole('radio', { name: left })).toBeFocused();
  errors.check();
});

test('the computer remembers you on this device, per game', async ({ page }) => {
  await page.goto('./?play=sps');
  await page.getByRole('button', { name: 'First to 3' }).click();
  await playToEnd(page, page, { use: 'keyboard', pick: () => ({ key: '1' }) });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hand-games:readers:sps')));
  expect(saved.seen).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => localStorage.getItem('hand-games:readers:swg'))).toBeNull();
});

test('the computer seals before your move is taken: no tap counts before its seal', async ({ page }) => {
  await page.goto('./?play=sps');
  await page.getByRole('button', { name: 'First to 3' }).click();
  // the envelope says "Sealed" once sealed; the buttons are enabled only then (its code: Check the seals)
  await expect(page.locator('.envelope.is-sealed')).toHaveText('Sealed');
  await expect(page.locator('.pad-btn').first()).toBeEnabled();
  await page.keyboard.press('2');
  await expect(page.locator('.envelope.is-open')).toHaveText('Opened');
  await expect(page.locator('.env-code')).toHaveCount(0);
});

test('after the toss: who won and who bats, for about 2 seconds, before the first ball', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?play=cricket');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await expect(page.locator('.pad-btn').first()).toBeEnabled();
  await page.getByRole('button', { name: /^4/ }).click();
  const banner = page.locator('.toss-banner');
  const bat = page.getByRole('button', { name: /^Bat first/ });
  await expect(banner.or(bat)).toBeVisible({ timeout: 8000 });
  if (await bat.isVisible()) await bat.click();
  await expect(banner).toBeVisible();
  await expect(banner).toHaveText(/(You|The computer) won the toss(You|The computer) bats? first/);
  await expect(page.locator('.status')).toHaveText(/won the toss and chose to (bat|bowl)\. (You bat|The computer bats) first\./);
  const t0 = Date.now();
  await expect(banner).toBeHidden({ timeout: 5000 });
  expect(Date.now() - t0).toBeGreaterThan(1200);
  // only then the first ball
  await expect(page.locator('.pad-btn').first()).toBeEnabled();
  errors.check();
});
