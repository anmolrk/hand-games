import { expect } from '@playwright/test';

/** Collect console errors and page errors; check none at the end. */
export function watchErrors(page) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  return { check: () => expect(errors, errors.join('\n')).toEqual([]) };
}

/** Wait until the round takes a move (the computer has sealed). */
export async function waitForTurn(root) {
  await expect(root.locator('.pad-btn').first()).toBeEnabled({ timeout: 15000 });
}

/** Play rounds with pick(i) until "Play again" shows. use: 'mouse' | 'keyboard'. */
export async function playToEnd(page, root, { pick, use, max = 400 }) {
  const again = root.getByRole('button', { name: 'Play again' });
  for (let i = 0; i < max; i++) {
    const bat = root.getByRole('button', { name: /^Bat first/ });
    const next = await Promise.race([
      again.waitFor({ timeout: 15000 }).then(() => 'over'),
      root.locator('.pad-btn:not([disabled])').first().waitFor({ timeout: 15000 }).then(() => 'move'),
      bat.waitFor({ timeout: 15000 }).then(() => 'choose'),
    ]);
    if (next === 'over') return i;
    // the toss may hand us a choice
    if (next === 'choose') {
      if (use === 'keyboard') await page.keyboard.press('b'); else await bat.click();
      continue;
    }
    const { label, key } = pick(i);
    if (use === 'keyboard') await page.keyboard.press(key);
    else await root.locator('.pad-btn', { hasText: new RegExp(`^${label}`) }).first().click();
    await expect(root.locator('.pad-btn:not([disabled])')).toHaveCount(0, { timeout: 5000 }).catch(() => {});
  }
  throw new Error('The match did not end');
}

/** Tab to the next control: WebKit, like Safari, moves to buttons only with Option+Tab. */
export const tabKey = (browserName) => (browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
