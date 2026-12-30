// The camera, voice, keyboard and touch flows, in the test build with a fake camera and simulated
// hand points (e2e/fake.js). These prove the game's flow; they do not prove that real hands are read.
import { test, expect } from '@playwright/test';
import { watchErrors } from './helpers.js';
import { FAKE_URL, fakeDevices, handOf, setHands, showSign } from './fake.js';

test.use({ baseURL: FAKE_URL });

async function openCricket(page) {
  await page.goto('./');
  await page.getByRole('button', { name: /Hand Cricket/ }).click();
  await expect(page.getByRole('heading', { name: 'Hand Cricket' })).toBeVisible();
}
const mode = (page, name) => page.getByRole('radio', { name }).click();
// tap "Play with my hand", then skip the setup (part 2 has its own tests)
async function startCam(page) {
  await page.getByRole('button', { name: 'Play with my hand' }).click();
  await page.getByRole('button', { name: 'Skip' }).click({ timeout: 15000 });
}
// count every moment in which a countdown shows while the camera is not ready yet
const watchEarlyCount = (page) => page.evaluate(() => {
  window.__early = 0;
  setInterval(() => { if (document.querySelector('.count') && document.querySelector('.cam-load, .cam--off, .setup')) window.__early++; }, 20);
});

test('part 1: no countdown before the camera and the model are ready', async ({ page }) => {
  const errors = watchErrors(page);
  await fakeDevices(page, { loadMs: 1500, firstLookMs: 1500 });
  await openCricket(page);
  await mode(page, 'Show');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await watchEarlyCount(page);
  await page.getByRole('button', { name: 'Play with my hand' }).click();
  await expect(page.locator('.cam-load')).toBeVisible();
  await expect(page.locator('.status')).toHaveText(/The count starts when it is ready|count starts in a moment/);
  await page.getByRole('button', { name: 'Skip' }).click({ timeout: 15000 });
  // the model's first look is done before the count
  await expect(page.locator('.count')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.cam-load')).toHaveCount(0);
  expect(await page.evaluate(() => window.__early)).toBe(0);
  // and a shown hand is read as the toss number
  await showSign(page, 7);
  await expect(page.locator('.status')).toHaveText(/You showed 7/, { timeout: 15000 });
  errors.check();
});

test('part 1: it gives up only after 4 seconds AND 20 looks, counted from the first real look', async ({ page }) => {
  await fakeDevices(page, { lookMs: 250 }); // a slow laptop: 4 looks a second
  await openCricket(page);
  await mode(page, 'Show');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await startCam(page);
  await expect(page.locator('.count.is-show')).toBeVisible({ timeout: 15000 });
  const shown = Date.now();
  await expect(page.locator('.status')).toHaveText(/can.t see a hand/, { timeout: 15000 });
  const waited = Date.now() - shown;
  // 4 s would be only 16 looks at this speed: it must wait for the 20th, about 5 s
  expect(waited).toBeGreaterThan(4600);
});

test('part 1: a dark picture is brightened for the model, and the dark hint shows', async ({ page }) => {
  await fakeDevices(page, { dark: true });
  await openCricket(page);
  // the helper itself, on a dark canvas
  const r = await page.evaluate(() => {
    const cv = document.createElement('canvas');
    cv.width = 640; cv.height = 480;
    const g = cv.getContext('2d');
    g.fillStyle = 'rgb(20,20,20)'; g.fillRect(0, 0, 640, 480);
    g.fillStyle = 'rgb(40,40,40)'; g.fillRect(200, 100, 200, 300); // a dim "hand"
    const out = window.__createLowLight().help(cv, 640, 480);
    const mean = (src, w, h) => {
      const c = document.createElement('canvas'); c.width = 16; c.height = 12;
      const x = c.getContext('2d'); x.drawImage(src, 0, 0, w, h, 0, 0, 16, 12);
      const d = x.getImageData(0, 0, 16, 12).data;
      let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3; return s / 192;
    };
    const bright = window.__createLowLight().help(Object.assign(document.createElement('canvas'), { width: 64, height: 48 }), 64, 48);
    return { light: out.light, helped: out.frame !== cv, width: out.frame.width, before: mean(cv, 640, 480), after: mean(out.frame, out.frame.width, out.frame.height), brightSame: bright.light < 70 };
  });
  expect(r.light).toBeLessThan(70);
  expect(r.helped).toBe(true);
  expect(r.width).toBe(160);
  expect(r.after).toBeGreaterThan(r.before * 3);
  // the game: the camera is dark for 2 seconds
  await mode(page, 'Show');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await startCam(page);
  await expect(page.locator('.cam-tip')).toHaveText('It is quite dark. Turn on a light or turn towards your screen.', { timeout: 15000 });
  // light on: the hint goes
  await page.evaluate(() => { window.__camColor = '#8c8c8c'; });
  await showSign(page, 3);
  await expect(page.locator('.cam-tip')).toHaveCount(0, { timeout: 5000 });
});

test('part 1: a small hand gets "Come a little closer", no hand "Hold your hand up in the picture"', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Show');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await startCam(page);
  await expect(page.locator('.count.is-show')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.cam-tip')).toHaveText('Hold your hand up in the picture.', { timeout: 5000 });
  // a small hand that keeps changing (2, 3, 2, …), so no number is settled while the hint comes
  await page.evaluate(([a, b]) => { let i = 0; window.__fakeHands = () => [(i++ % 2 ? a : b)]; }, [handOf(2, { size: 0.9 }), handOf(3, { size: 0.9 })]);
  await expect(page.locator('.cam-tip')).toHaveText('Come a little closer.', { timeout: 5000 });
});

test('a camera that is not allowed: one line, and tap still plays', async ({ page }) => {
  const errors = watchErrors(page);
  await fakeDevices(page, { deny: ['camera'] });
  await openCricket(page);
  await mode(page, 'Show');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await page.getByRole('button', { name: 'Play with my hand' }).click();
  await expect(page.getByText('The camera is not allowed')).toBeVisible();
  await page.locator('.pad-btn', { hasText: /^3/ }).first().click();
  await expect(page.locator('.status')).toHaveText(/You showed 3/);
  errors.check();
});

test('a microphone that is not allowed: one line, no countdown, and tap still plays', async ({ page }) => {
  await fakeDevices(page, { deny: ['microphone'] });
  await openCricket(page);
  await mode(page, 'Say');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await page.getByRole('button', { name: 'Play with my voice' }).click();
  await expect(page.getByText('The microphone is not allowed')).toBeVisible();
  await expect(page.locator('.count')).toHaveCount(0);
  await page.locator('.pad-btn', { hasText: /^4/ }).first().click();
  await expect(page.locator('.status')).toHaveText(/You showed 4/);
});

test('part 2: the setup once: an open hand, a tick, a fist, a tick, then the game', async ({ page }) => {
  const errors = watchErrors(page);
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Show');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await watchEarlyCount(page);
  await page.getByRole('button', { name: 'Play with my hand' }).click();
  await expect(page.locator('.setup-text')).toHaveText('Show me an open hand.', { timeout: 15000 });
  await expect(page.locator('.setup .hand--outline')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  const t0 = Date.now();
  await showSign(page, 'open');
  await expect(page.locator('.setup-tick')).toBeVisible();
  await expect(page.locator('.setup-text')).toHaveText('Now a fist.');
  await showSign(page, 'fist');
  await expect(page.locator('.setup-tick')).toBeVisible();
  await expect(page.locator('.setup')).toHaveCount(0);
  expect(Date.now() - t0).toBeLessThan(6000);
  await setHands(page);
  await expect(page.locator('.count')).toBeVisible();
  expect(await page.evaluate(() => window.__early)).toBe(0);
  // not again in this visit: another game, the camera again
  await page.getByRole('button', { name: 'All games' }).click();
  await page.getByRole('button', { name: /Stone Paper Scissors/ }).click();
  await mode(page, 'Show');
  await page.getByRole('button', { name: 'First to 3' }).click();
  await page.getByRole('button', { name: 'Play with my hand' }).click();
  await expect(page.locator('.count')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.setup')).toHaveCount(0);
  errors.check();
});

test('part 2: Skip starts the game at once', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Show');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await page.getByRole('button', { name: 'Play with my hand' }).click();
  await page.getByRole('button', { name: 'Skip' }).click({ timeout: 15000 });
  await expect(page.locator('.setup')).toHaveCount(0);
  await expect(page.locator('.count')).toBeVisible({ timeout: 2000 });
});

for (const [w, h] of [[390, 664], [360, 640]]) {
  test(`part 3: a phone at ${w}x${h}: score, scene and buttons on one screen, no scrolling`, async ({ browser, browserName }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: browserName !== 'webkit' ? true : undefined, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await fakeDevices(page);
    await openCricket(page);
    await page.getByRole('button', { name: /^Odd/ }).click();
    await page.locator('.pad-btn:not([disabled])').first().waitFor();
    const fits = () => page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const [board, arena, pad] = ['.board', '.arena', '.pad'].map(box);
      return { boardTop: board.top, boardOneLine: board.height < 60, arenaBottom: arena.bottom, padBottom: pad.bottom, H: innerHeight, sideways: document.documentElement.scrollWidth > innerWidth };
    });
    // it scrolled there by itself
    await expect.poll(async () => (await fits()).boardTop).toBeGreaterThanOrEqual(0);
    let f = await fits();
    expect(f.boardOneLine).toBe(true);
    expect(f.padBottom).toBeLessThanOrEqual(f.H);
    expect(f.sideways).toBe(false);
    // no keyboard letters on a touch screen
    expect(await page.locator('.game kbd:visible').count()).toBe(0);
    // with the camera on: the picture is in the scene, the buttons one slim row
    await mode(page, 'Show');
    await startCam(page);
    await expect(page.locator('.arena .cam-window')).toBeVisible();
    await expect(page.locator('.player--you')).toBeHidden();
    await expect(page.locator('.pad--slim')).toBeVisible();
    const rows = await page.evaluate(() => new Set([...document.querySelectorAll('.pad-btn')].map((b) => Math.round(b.getBoundingClientRect().top))).size);
    expect(rows).toBe(1);
    f = await fits();
    expect(f.padBottom).toBeLessThanOrEqual(f.H);
    expect(f.boardTop).toBeGreaterThanOrEqual(0);
    // the count is over the camera picture
    await expect(page.locator('.arena-cam .count')).toBeVisible({ timeout: 5000 });
    await ctx.close();
  });
}

test('part 3: on a computer the camera picture is in the scene, beside the computer\'s hand', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await expect(page.locator('.game kbd:visible')).not.toHaveCount(0); // a computer shows the keys
  await mode(page, 'Show');
  await page.getByRole('button', { name: /^Odd/ }).click();
  await startCam(page);
  const [cam, cpu, arena] = await Promise.all(['.arena-cam', '.player--cpu', '.arena'].map((s) => page.locator(s).boundingBox()));
  expect(cam.x).toBeGreaterThanOrEqual(arena.x);
  expect(cam.y + cam.height).toBeLessThanOrEqual(arena.y + arena.height + 1);
  expect(cam.x + cam.width).toBeLessThan(cpu.x);
});

test('part 4: hands free with the camera: the toss call, bat or bowl, every ball, and thumbs up for the next match', async ({ page }) => {
  test.setTimeout(240000);
  const errors = watchErrors(page);
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Show');
  // the camera can start before the toss
  await startCam(page);
  await expect(page.getByRole('button', { name: /^Odd/ })).toContainText('1 finger');
  await expect(page.getByRole('button', { name: /^Even/ })).toContainText('2 fingers');
  await page.waitForTimeout(600); // a sign must be new: not held from before the choice appeared
  await showSign(page, 1);
  await expect(page.locator('.status')).toHaveText('You called odd.', { timeout: 8000 });
  // the toss ball: show 1 (sum with the computer decides)
  await expect(page.locator('.count.is-show')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.status')).toHaveText(/You showed 1/, { timeout: 10000 });
  // if we won the toss: the 1 still held does not choose; hand away, then 2 fingers is bowl
  const chose = await page.getByRole('heading', { name: /Bat or bowl/ }).waitFor({ timeout: 4000 }).then(() => true, () => false);
  if (chose) {
    await expect(page.getByRole('button', { name: /^Bat first/ })).toContainText('1 finger');
    await page.waitForTimeout(1500);
    await expect(page.getByRole('heading', { name: /Bat or bowl/ })).toBeVisible(); // the held 1 did not count
    await setHands(page);
    await page.waitForTimeout(400);
    await showSign(page, 2);
    await expect(page.locator('.status')).toHaveText(/chose to bowl/, { timeout: 8000 });
  }
  // the match: a new number on every "show", until the end
  const again = page.getByRole('button', { name: /Play again/ });
  for (let i = 0; i < 300 && !(await again.isVisible()); i++) {
    const next = await Promise.race([
      page.locator('.count.is-show').waitFor({ timeout: 15000 }).then(() => 'show'),
      again.waitFor({ timeout: 15000 }).then(() => 'over'),
    ]).catch(() => 'none');
    if (next !== 'show') continue;
    await showSign(page, [3, 7, 1, 9, 4, 10, 2, 8, 6, 5][i % 10]);
    await page.locator('.count.is-show').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  }
  await expect(again).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('button', { name: /Play again/ })).toContainText('thumbs up');
  await setHands(page);
  await page.waitForTimeout(600);
  await showSign(page, 'up');
  await expect(page.getByRole('heading', { name: /odd or even/ })).toBeVisible({ timeout: 8000 });
  errors.check();
});

test('part 4: first to 3, 5 or 10 by sign; by voice "odd", "bowling", "तीन" and "फिर से"', async ({ page }) => {
  test.setTimeout(240000);
  await fakeDevices(page);
  await page.goto('./');
  await page.getByRole('button', { name: /Stone Paper Scissors/ }).click();
  await expect(page.getByRole('button', { name: /^First to 3/ })).toContainText('3 fingers');
  await expect(page.getByRole('button', { name: /^First to 10/ })).toContainText('fist');
  await mode(page, 'Show');
  await startCam(page);
  await page.waitForTimeout(1200);
  await showSign(page, 3);
  await expect(page.locator('.board')).toContainText('First to 3', { timeout: 8000 });
  // voice, in cricket
  await page.getByRole('button', { name: 'All games' }).click();
  await page.getByRole('button', { name: /Hand Cricket/ }).click();
  await mode(page, 'Say');
  // "odd" for the call, "four" for the toss ball, "bowling" if we won the toss, then "four" for every ball
  await page.evaluate(() => { window.__sayQueue = ['odd', 'four', 'bowling']; window.__say = 'four'; });
  await page.getByRole('button', { name: 'Play with my voice' }).click();
  await expect(page.locator('.board')).toContainText(/You bat|Computer bats/, { timeout: 20000 });
  const tossLine = await page.evaluate(() => [...document.querySelectorAll('.status')].map((e) => e.textContent).join(' '));
  expect(tossLine).not.toContain('Bat or bowl');
  expect(await page.evaluate(() => window.__sayQueue.length)).toBeLessThanOrEqual(1);
  // the computer chose, or we said "bowling"
  const youBowl = await page.locator('.board').textContent();
  if (await page.evaluate(() => window.__sayQueue.length === 0)) expect(youBowl).toContain('Computer bats');
  // Hindi: "फिर से" for the next match
  await page.getByRole('button', { name: 'All games' }).click();
  await page.getByRole('button', { name: /Stone Paper Scissors/ }).click();
  await mode(page, 'Say');
  await page.evaluate(() => { window.__sayQueue = ['तीन']; window.__say = 'stone'; });
  await page.getByRole('button', { name: 'Play with my voice' }).click();
  await expect(page.locator('.board')).toContainText('First to 3', { timeout: 10000 });
  await expect(page.getByRole('button', { name: /Play again/ })).toBeVisible({ timeout: 60000 });
  await page.evaluate(() => { window.__sayQueue = ['फिर से']; });
  await expect(page.getByRole('heading', { name: /First to how many/ })).toBeVisible({ timeout: 10000 });
});
