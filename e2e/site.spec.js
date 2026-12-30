import { test, expect } from '@playwright/test';
import { watchErrors } from './helpers.js';

test('#theme, #bg and #embed=1 as in the cube: no header or footer when embedded', async ({ page }) => {
  await page.goto('./#theme=dark&bg=ocean&embed=1');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(root).toHaveAttribute('data-bg', 'ocean');
  await expect(page.locator('header.top')).toHaveCount(0);
  await expect(page.locator('footer.foot')).toHaveCount(0);
  await page.goto('./');
  await expect(page.locator('footer.foot').getByRole('link', { name: 'Lab' })).toHaveAttribute('href', /\/lab$/);
});

test('no sideways scrolling from 360px, and 44px touch targets', async ({ page }) => {
  for (const url of ['./', './?play=cricket', './?play=swg']) {
    await page.setViewportSize({ width: 360, height: 760 });
    await page.goto(url);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const small = await page.evaluate(() => [...document.querySelectorAll('main button, main a, main summary')]
      .filter((e) => e.offsetParent && !e.closest('.how-card, .seals-why'))
      .map((e) => [e.textContent.trim().slice(0, 20), e.getBoundingClientRect().height])
      .filter(([, h]) => h < 44));
    expect(small).toEqual([]);
  }
});

test('inside a sandboxed frame on another origin, like the portfolio Lab', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('http://127.0.0.1:4392/');
  const frame = page.frameLocator('#f');
  await frame.getByRole('button', { name: /Stone Paper Scissors/ }).click();
  await frame.getByRole('button', { name: 'First to 3' }).click();
  await expect(frame.locator('.pad-btn').first()).toBeEnabled();
  await frame.locator('.pad-btn').first().click();
  await expect(frame.locator('.status')).toHaveText(/You: Stone/);
  await expect(frame.locator('header.top')).toHaveCount(0);
  errors.check();
});

test('the camera and the microphone are asked for only after a clearly named tap', async ({ page }) => {
  const asked = [];
  await page.exposeFunction('noteAsk', (k) => asked.push(k));
  await page.addInitScript(() => {
    const no = async () => { window.noteAsk('camera'); throw new DOMException('no', 'NotAllowedError'); };
    if (window.MediaDevices) Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { value: no, configurable: true });
  });
  await page.goto('./?play=cricket');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await page.getByRole('radio', { name: 'Show' }).click();
  expect(asked).toEqual([]);
  await expect(page.getByText('The picture stays on this device')).toBeVisible();
  await page.getByRole('button', { name: 'Play with my hand' }).click();
  // the model loads, then the camera is asked for, and a "no" keeps the game usable
  await expect(page.getByText('The camera is not allowed')).toBeVisible({ timeout: 60000 });
  await expect.poll(() => asked).toEqual(['camera']);
  await expect(page.locator('.pad-btn').first()).toBeEnabled();
  await page.locator('.pad-btn').nth(2).click();
  await expect(page.locator('.status')).toHaveText(/You showed 3/);
});
