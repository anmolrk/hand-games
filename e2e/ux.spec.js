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
// wait for the next thing to do: 'ball' (a move is taken), 'over'; "Bat or bowl?" is answered with 1
async function turn(page) {
  const bat = page.getByRole('button', { name: /^Bat first/ });
  for (;;) {
    const st = await Promise.race([
      page.locator('.pad-btn:not([disabled])').first().waitFor({ timeout: 20000 }).then(() => 'ball'),
      bat.waitFor({ timeout: 20000 }).then(() => 'choose'),
      page.getByRole('button', { name: /Play again/ }).waitFor({ timeout: 20000 }).then(() => 'over'),
    ]);
    if (st !== 'choose') return st;
    await page.keyboard.press('1');
    await bat.waitFor({ state: 'detached' });
  }
}
const moves = (page) => page.evaluate(() => (window.__trace || []).filter((t) => t.startsWith('move:')).length);
// "All games"; in the middle of a match it asks first: Leave
async function allGames(page) {
  await page.getByRole('button', { name: 'All games' }).click();
  const leave = page.getByRole('button', { name: 'Leave' });
  if (await leave.isVisible().catch(() => false)) await leave.click();
  await expect(page.getByRole('heading', { name: 'What do you want to play?' })).toBeVisible();
}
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
  await allGames(page);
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
  // odd, then the toss ball read from the same 1 (the sum with the computer decides)
  await expect(page.locator('.status')).toHaveText(/You showed 1/, { timeout: 15000 });
  expect(await page.evaluate(() => window.__trace.filter((t) => t.startsWith('move:')).length)).toBe(1);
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
    const before = await moves(page);
    await showSign(page, [3, 7, 1, 9, 10, 2, 8, 6, 5][Math.floor(Math.random() * 9)]); // random: a cycle would be learned
    await expect.poll(() => moves(page), { timeout: 15000 }).toBe(before + 1);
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
  await allGames(page);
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
  await allGames(page);
  await page.getByRole('button', { name: /Stone Paper Scissors/ }).click();
  await mode(page, 'Say');
  await page.evaluate(() => { window.__sayQueue = ['तीन']; window.__say = 'stone'; });
  await page.getByRole('button', { name: 'Play with my voice' }).click();
  await expect(page.locator('.board')).toContainText('First to 3', { timeout: 10000 });
  await expect(page.getByRole('button', { name: /Play again/ })).toBeVisible({ timeout: 60000 });
  await page.evaluate(() => { window.__sayQueue = ['फिर से']; });
  await expect(page.getByRole('heading', { name: /First to how many/ })).toBeVisible({ timeout: 10000 });
});

test('part 5: the keys tip, a pressed key moves its button, the number pad, and the tip goes after three key moves', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await page.keyboard.press('Enter'); // Odd: the main button
  await expect(page.locator('.key-tip')).toHaveText('Tip: press 1 to 9, and 0 for 10.');
  await page.locator('.pad-btn:not([disabled])').first().waitFor();
  await page.keyboard.press('Numpad7');
  await expect(page.locator('.pad-btn.is-pressed')).toHaveText(/^7/);
  await expect(page.locator('.status')).toHaveText(/You showed 7/);
  for (const k of ['3', '4']) {
    await turn(page);
    await page.keyboard.press(k);
    await page.waitForTimeout(100);
  }
  await expect(page.locator('.key-tip')).toHaveCount(0);
  await page.goto('./');
  await page.getByRole('button', { name: /Hand Cricket/ }).click();
  await page.keyboard.press('Enter');
  await page.locator('.pad-btn:not([disabled])').first().waitFor();
  await expect(page.locator('.key-tip')).toHaveCount(0);
});

test('part 5: quick keys: a number pressed during the result skips it and counts for the next ball, always after its seal', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await page.keyboard.press('Enter');
  await turn(page);
  await page.keyboard.press('2'); // the toss
  await turn(page);
  let quick = 0;
  for (let i = 0; i < 40 && quick < 4; i++) {
    if ((await turn(page)) === 'over') {
      // a short match: the next one, by keys (Play again, then Odd and the toss)
      await page.keyboard.press('Enter');
      await page.getByRole('heading', { name: /odd or even/ }).waitFor();
      await page.keyboard.press('Enter');
      await turn(page);
      await page.keyboard.press('5');
      continue;
    }
    const before = await moves(page);
    await page.keyboard.press(String((i % 9) + 1));
    // the result shows: press the next number at once
    await expect.poll(() => moves(page)).toBe(before + 1);
    if (await page.getByRole('button', { name: /Play again/ }).isVisible()) continue;
    const t0 = Date.now();
    await page.keyboard.press(String(((i + 4) % 9) + 1));
    // it skipped the result: the next ball is played well before the result's own pause would end
    const played = await expect.poll(() => moves(page), { timeout: 3000 }).toBe(before + 2).then(() => true, () => false);
    if (played) { quick++; expect(Date.now() - t0).toBeLessThan(1000); }
  }
  expect(quick).toBeGreaterThanOrEqual(4);
  const trace = await page.evaluate(() => window.__trace);
  // every move came right after the seal of its own round
  for (let i = 0; i < trace.length; i++) if (trace[i].startsWith('move:')) expect(trace[i - 1]).toBe(`sealed:${trace[i].slice(5)}`);
});

test('part 5: from the toss to "Play again" without the mouse; Esc asks first; ? lists the keys; M, C, V, T', async ({ page }) => {
  test.setTimeout(240000);
  const errors = watchErrors(page);
  await fakeDevices(page);
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'What do you want to play?' })).toBeVisible();
  await page.keyboard.press('1'); // Hand Cricket
  await expect(page.getByRole('heading', { name: 'Hand Cricket' })).toBeVisible();
  // ? lists the keys, Esc closes the list
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keys' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // M is the sound; C, V, T the way of playing
  const sound = page.locator('.game-bar .icon-btn').first();
  const was = await sound.getAttribute('aria-pressed');
  await page.keyboard.press('m');
  await expect(sound).not.toHaveAttribute('aria-pressed', was);
  await page.keyboard.press('m');
  await page.keyboard.press('c');
  await expect(page.getByRole('radio', { name: 'Show' })).toBeChecked();
  await page.keyboard.press('v');
  await expect(page.getByRole('radio', { name: 'Say' })).toBeChecked();
  await page.keyboard.press('t');
  await expect(page.getByRole('radio', { name: 'Tap' })).toBeChecked();
  // the match by keys only
  await page.keyboard.press('Enter'); // Odd
  for (let i = 0; i < 400; i++) {
    const state = await Promise.race([
      page.getByRole('button', { name: /Play again/ }).waitFor({ timeout: 15000 }).then(() => 'over'),
      page.locator('.pad-btn:not([disabled])').first().waitFor({ timeout: 15000 }).then(() => 'ball'),
      page.getByRole('button', { name: /^Bat first/ }).waitFor({ timeout: 15000 }).then(() => 'choose'),
    ]);
    if (state === 'over') break;
    await page.keyboard.press(state === 'choose' ? '1' : String(Math.floor(Math.random() * 10))); // random: a cycle would be learned
    await page.waitForTimeout(120);
    // Esc in the middle asks first; Stay keeps the match
    if (i === 3) {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Leave this match?' })).toBeVisible();
      await page.keyboard.press('Enter'); // Stay has the focus
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Hand Cricket' })).toBeVisible();
    }
  }
  await expect(page.getByRole('button', { name: /Play again/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /odd or even/ })).toBeVisible();
  // not in a match: Esc goes back at once
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'What do you want to play?' })).toBeVisible();
  errors.check();
});

test('part 5: typing in a field never triggers the keys', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await page.evaluate(() => { const i = document.createElement('input'); i.id = 'field'; document.querySelector('.game-bar').append(i); });
  await page.locator('#field').fill('');
  await page.locator('#field').press('1');
  await page.locator('#field').press('m');
  await page.locator('#field').press('c');
  await page.locator('#field').press('?');
  await page.locator('#field').press('Escape');
  await expect(page.getByRole('radio', { name: 'Tap' })).toBeChecked();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /odd or even/ })).toBeVisible();
  await expect(page.locator('#field')).toHaveValue('1mc?');
});

test('part 6: rhythm: "3, 2, 1, show" for the toss and the first two balls, then "ready, show"', async ({ page }) => {
  test.setTimeout(240000);
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Show');
  await startCam(page);
  // the counts seen, in order, with their time
  await page.evaluate(() => {
    window.__counts = [];
    let last = null;
    setInterval(() => {
      const c = document.querySelector('.count')?.textContent ?? null;
      if (c !== last && c) window.__counts.push({ c, at: performance.now() });
      last = c;
    }, 15);
  });
  // play until one match has the toss and at least three balls (a match can end after two balls)
  let runs = [];
  let kinds = [];
  for (let match = 0; match < 8 && runs.length < 4; match++) {
    const from = await page.evaluate(() => { window.__counts = []; return (window.__trace || []).length; });
    await page.waitForTimeout(700);
    await page.keyboard.press('1'); // odd
    for (let i = 0; i < 12; i++) {
      if ((await turn(page)) === 'over') break;
      await setHands(page);
      await page.locator('.count.is-show').waitFor({ timeout: 10000 });
      const before = await moves(page);
      await showSign(page, [7, 6, 8, 3, 9, 2, 1, 10][Math.floor(Math.random() * 8)]);
      await expect.poll(() => moves(page), { timeout: 10000 }).toBe(before + 1); // read, shown 0.7 s, counted
    }
    const counts = await page.evaluate(() => window.__counts.map((x) => x.c));
    runs = [];
    let cur = [];
    for (const c of counts) { cur.push(c); if (c === 'Show!') { runs.push(cur); cur = []; } }
    // the game's own record of its counts in this match: =n, n >= 2 is "ready, show"
    kinds = await page.evaluate((f) => window.__trace.slice(f).filter((t) => t.startsWith('count:')).map((t) => Number(t.split('=')[1])), from);
    if (runs.length < 4) { await page.getByRole('button', { name: /Play again/ }).click(); await setHands(page); }
  }
  expect(runs[0]).toEqual(['3', '2', '1', 'Show!']); // the toss
  expect(runs[1]).toEqual(['3', '2', '1', 'Show!']); // ball 1
  expect(runs[2]).toEqual(['3', '2', '1', 'Show!']); // ball 2
  expect(kinds.slice(0, 3)).toEqual([0, 0, 1]);
  for (const n of kinds.slice(3)) expect(n).toBeGreaterThanOrEqual(2); // every later ball: short
  expect(runs.slice(3).some((r) => r[0] === 'Ready')).toBe(true);
  // "ready, show": two beats, about 0.9 s
  const at = await page.evaluate(() => window.__counts);
  const iReady = at.findIndex((x) => x.c === 'Ready');
  expect(at[iReady + 1].at - at[iReady].at).toBeGreaterThan(350);
  expect(at[iReady + 1].at - at[iReady].at).toBeLessThan(700);
});

test('part 6: a result stays about 1.1 s, an out longer; any key or tap skips it', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await page.keyboard.press('Enter');
  await turn(page);
  await page.keyboard.press('5');
  // the time from each move to the next round's seal: the result's pause (and the computer's quick think)
  const gaps = () => page.evaluate(() => {
    const t = window.__trace; const at = window.__traceAt; const out = [];
    for (let i = 0; i < t.length; i++) if (t[i].startsWith('move:')) { const j = t.findIndex((x, k) => k > i && x.startsWith('sealed:')); if (j > 0) out.push(Math.round(at[j] - at[i])); }
    return out;
  });
  const statuses = [];
  for (let i = 0; i < 8; i++) {
    if ((await turn(page)) === 'over') break;
    await page.keyboard.press(String((i % 9) + 1));
    await page.locator('.pad-btn.is-picked').waitFor();
    statuses.push(await page.locator('.status').textContent());
    await page.locator('.pad-btn.is-picked').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  }
  const g = (await gaps()).slice(1, 1 + statuses.length); // skip the toss
  statuses.forEach((st, i) => {
    if (g[i] === undefined) return;
    if (/Out!/.test(st)) expect(g[i]).toBeGreaterThan(2000);
    else if (!/innings|target|win/i.test(st)) { expect(g[i]).toBeGreaterThan(1000); expect(g[i]).toBeLessThan(1500); }
  });
  // any key (not a move) or a tap: the next ball comes at once
  for (const how of ['key', 'tap']) {
    if ((await turn(page)) === 'over') break;
    await page.keyboard.press('3');
    await page.locator('.pad-btn.is-picked').waitFor();
    const n = (await gaps()).length;
    if (how === 'key') await page.keyboard.press('x');
    else await page.locator('.arena').click({ position: { x: 20, y: 20 } });
    // the next ball comes at once (or the match is over, and its end shows)
    await expect.poll(async () => (await gaps()).length > n || (await page.getByRole('button', { name: /Play again/ }).isVisible()), { timeout: 5000 }).toBe(true);
    if ((await gaps()).length > n) expect((await gaps()).at(-1)).toBeLessThan(700);
  }
});

test('part 7: a read sign shows big for 0.7 s with "Not my sign", the envelope still closed; Not my sign and Backspace play the ball again; two misses offer the buttons', async ({ page }) => {
  const errors = watchErrors(page);
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Show');
  await startCam(page);
  await page.waitForTimeout(600);
  await page.keyboard.press('1'); // odd
  const moved = () => page.evaluate(() => window.__trace.filter((t) => t.startsWith('move:')).length);
  // the toss: 7 is read, shown big; the envelope is still sealed
  await page.locator('.count.is-show').waitFor({ timeout: 10000 });
  await showSign(page, 7);
  await expect(page.locator('.cam-confirm')).toContainText('You: 7');
  await expect(page.locator('.envelope')).toHaveClass(/is-sealed/);
  expect(await moved()).toBe(0);
  // "Not my sign": the same ball again, nothing counted
  await page.getByRole('button', { name: /Not my sign/ }).click();
  await expect(page.locator('.cam-confirm')).toHaveCount(0);
  await expect(page.locator('.status')).toHaveText('Sorry. Show it again.');
  expect(await moved()).toBe(0);
  // again 7, and Backspace: the second miss in a row, so the buttons are offered
  await setHands(page);
  await page.locator('.count.is-show').waitFor({ timeout: 10000 });
  await showSign(page, 7);
  await expect(page.locator('.cam-confirm')).toBeVisible();
  await page.keyboard.press('Backspace');
  await expect(page.locator('.cam-confirm')).toHaveCount(0);
  expect(await moved()).toBe(0);
  await expect(page.locator('.pad-invite')).toContainText('Tap your number here');
  // now let it count: shown for about 0.7 s, then the result
  await setHands(page);
  await page.locator('.count.is-show').waitFor({ timeout: 10000 });
  await page.evaluate(() => {
    new MutationObserver(() => { if (!window.__confirmAt && document.querySelector('.cam-confirm')) window.__confirmAt = performance.now(); }).observe(document.body, { subtree: true, childList: true });
  });
  await showSign(page, 8);
  await expect(page.locator('.status')).toHaveText(/You showed 8/, { timeout: 5000 });
  expect(await moved()).toBe(1);
  const shown = await page.evaluate(() => window.__traceAt[window.__trace.lastIndexOf('move:0')] - window.__confirmAt);
  expect(shown).toBeGreaterThan(650);
  expect(shown).toBeLessThan(900);
  await expect(page.locator('.pad-invite')).toHaveCount(0); // a good reading: no more invite
  errors.check();
});

test('part 8: less to read: one line for what it expected, "Show me why" for the rest; Sealed and Opened; Forget me under More', async ({ page }) => {
  await fakeDevices(page);
  await page.goto('./?play=sps');
  await page.getByRole('button', { name: /^First to 5/ }).click();
  for (let i = 0; i < 3; i++) {
    if ((await turn(page)) === 'over') break;
    await expect(page.locator('.envelope')).toHaveText('Sealed');
    await page.keyboard.press(String((i % 3) + 1));
    await expect(page.locator('.envelope')).toHaveText('Opened');
    await page.locator('.pad-btn.is-picked').waitFor({ state: 'detached' });
  }
  await expect(page.locator('.expected-line')).toHaveText(/^(I expected \w+\. You played \w+\.( You surprised me\.)?|No favourite yet\. You played \w+\.)$/);
  await expect(page.locator('.bars')).toBeHidden();
  await expect(page.locator('.meter')).toBeHidden();
  await page.getByText('Show me why').click();
  await expect(page.locator('.bars')).toBeVisible();
  await expect(page.locator('.meter')).toBeVisible();
  await expect(page.locator('.env-code')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Forget me' })).toBeHidden();
  await page.getByText('More', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Forget me' })).toBeVisible();
  await expect(page.locator('.more-menu')).toContainText('stays in this browser');
});

const runs = (page) => page.locator('.board-cells div').first().locator('dd').textContent();
const hide = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { value: h, configurable: true });
  Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
async function camMatch(page) {
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Show');
  await startCam(page);
  await page.waitForTimeout(600);
  await page.keyboard.press('1');
  await page.locator('.count.is-show').waitFor({ timeout: 10000 });
  await showSign(page, 7);
  await expect(page.locator('.status')).toHaveText(/You showed 7/, { timeout: 10000 });
  await setHands(page);
  await turn(page);
}

test('part 9: a hidden tab (or a locked phone) pauses; Continue goes on, the score stays', async ({ page }) => {
  const errors = watchErrors(page);
  await camMatch(page);
  await page.locator('.count').waitFor({ timeout: 10000 });
  const before = await page.locator('.board').textContent();
  await hide(page, true);
  await hide(page, false);
  await expect(page.locator('.pause-line')).toHaveText('Paused while you were away from the page. Your score is kept.');
  await expect(page.locator('.status')).toHaveText(/Paused while you were away/);
  await expect(page.getByRole('button', { name: 'Play by tap' })).toBeVisible();
  await expect(page.locator('.count')).toHaveCount(0);
  await page.waitForTimeout(2500); // nothing goes on by itself
  await expect(page.locator('.pause')).toBeVisible();
  expect(await page.locator('.board').textContent()).toBe(before);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.pause')).toHaveCount(0);
  await page.locator('.count.is-show').waitFor({ timeout: 10000 });
  const n = await moves(page);
  await showSign(page, 3);
  await expect.poll(() => moves(page), { timeout: 10000 }).toBe(n + 1);
  errors.check();
});

test('part 9: the camera pulled out: pause; Play by tap keeps the score and plays on', async ({ page }) => {
  await camMatch(page);
  const before = await page.locator('.board').textContent();
  await page.evaluate(() => window.__camStream.getVideoTracks()[0].dispatchEvent(new Event('ended')));
  await expect(page.locator('.pause-line')).toHaveText(/The camera stopped/);
  expect(await page.locator('.board').textContent()).toBe(before);
  await page.getByRole('button', { name: 'Play by tap' }).click();
  await expect(page.getByRole('radio', { name: 'Tap' })).toBeChecked();
  await expect(page.locator('.pause')).toHaveCount(0);
  expect(await page.locator('.board').textContent()).toBe(before);
  await turn(page);
  const n = await moves(page);
  await page.keyboard.press('4');
  await expect.poll(() => moves(page)).toBe(n + 1);
});

test('part 9: a microphone error: pause; Continue asks for the microphone again and listens', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Say');
  await page.evaluate(() => { window.__sayQueue = ['odd', 'five']; window.__say = ''; });
  await page.getByRole('button', { name: 'Play with my voice' }).click();
  await expect(page.locator('.status')).toHaveText(/You showed 5/, { timeout: 15000 });
  await turn(page);
  await page.evaluate(() => { window.__sayError = 'audio-capture'; });
  await expect(page.locator('.pause-line')).toHaveText('The microphone stopped working. Your score is kept.', { timeout: 15000 });
  const asked = await page.evaluate(() => window.__asked.length);
  await page.evaluate(() => { window.__sayError = null; window.__say = 'three'; });
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect.poll(() => page.evaluate(() => window.__asked.length)).toBe(asked + 1);
  const n = await moves(page);
  await expect.poll(() => moves(page), { timeout: 15000 }).toBe(n + 1);
});

test('part 9: changing Show, Say or Tap mid-match keeps the score; the way of playing and the sound are kept, the camera never starts by itself', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await page.keyboard.press('Enter');
  await turn(page);
  await page.keyboard.press('5');
  for (let i = 0; i < 3; i++) { if ((await turn(page)) === 'over') break; await page.keyboard.press(String(i + 6)); await page.waitForTimeout(100); }
  await turn(page);
  const before = await page.locator('.board').textContent();
  await mode(page, 'Show');
  await mode(page, 'Say');
  await mode(page, 'Tap');
  expect(await page.locator('.board').textContent()).toBe(before);
  // the sound off and Say, kept for the next visit
  await mode(page, 'Say');
  await page.keyboard.press('m');
  await page.goto('./');
  await page.getByRole('button', { name: /Snake Water Gun/ }).click();
  await expect(page.getByRole('radio', { name: 'Say' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Sound off' })).toBeVisible();
  await page.getByRole('button', { name: /^First to 3/ }).click();
  await expect(page.getByRole('button', { name: 'Play with my voice' })).toBeVisible();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__asked)).toEqual([]); // nothing asked for by itself
  // the camera too: remembered, but only started by its tap
  await mode(page, 'Show');
  await page.goto('./?play=sps');
  await expect(page.getByRole('radio', { name: 'Show' })).toBeChecked();
  await page.getByRole('button', { name: /^First to 3/ }).click();
  await expect(page.getByRole('button', { name: 'Play with my hand' })).toBeVisible();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__asked)).toEqual([]);
});

test('part 9: the camera permission taken away mid-match: pause, and the score stays', async ({ page }) => {
  await camMatch(page);
  const before = await page.locator('.board').textContent();
  await page.evaluate(() => window.__camPerm.revoke());
  await expect(page.locator('.pause-line')).toHaveText(/The camera stopped: it was unplugged, or its permission was taken away/);
  expect(await page.locator('.board').textContent()).toBe(before);
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play by tap' })).toBeVisible();
});

test('part 3: on a phone, starting the camera before the toss brings the scene (and the setup) into view', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Show');
  await page.getByRole('button', { name: 'Play with my hand' }).click();
  await page.locator('.setup').waitFor();
  await expect.poll(() => page.evaluate(() => { const r = document.querySelector('.arena').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })).toBe(true);
  await ctx.close();
});

test('fix: during the setup only one message shows (no "Hold your hand up" over it); in the dark, "It is quite dark" takes its place', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Show');
  await page.getByRole('button', { name: 'Play with my hand' }).click();
  await expect(page.locator('.setup-text')).toHaveText('Show me an open hand.');
  await page.waitForTimeout(2500); // long enough for the no-hand hint
  await expect(page.locator('.cam-tip')).toHaveCount(0);
  await expect(page.locator('.setup-text')).toHaveText('Show me an open hand.');
  await page.evaluate(() => { window.__camColor = '#090909'; });
  await expect(page.locator('.setup-text')).toHaveText(/It is quite dark/, { timeout: 5000 });
  await expect(page.locator('.cam-tip')).toHaveCount(0);
});

test('fix: "It is quite dark" only while no hand is found or the reading is not sure', async ({ page }) => {
  await fakeDevices(page, { dark: true });
  await openCricket(page);
  await mode(page, 'Show');
  await startCam(page);
  await expect(page.locator('.cam-tip')).toHaveText(/It is quite dark/, { timeout: 5000 }); // no hand
  await showSign(page, 3); // read well, still dark
  await expect(page.locator('.cam-read')).toContainText('3');
  await expect(page.locator('.cam-tip')).toHaveCount(0);
  await page.waitForTimeout(2500);
  await expect(page.locator('.cam-tip')).toHaveCount(0);
  await setHands(page); // the hand goes: the hint comes back
  await expect(page.locator('.cam-tip')).toHaveText(/It is quite dark/, { timeout: 5000 });
});

test('fix: the result line stays until the next "Show!" (camera), and until the next result (tap)', async ({ page }) => {
  await fakeDevices(page);
  await openCricket(page);
  await mode(page, 'Show');
  await startCam(page);
  await page.waitForTimeout(600);
  await page.keyboard.press('1');
  await page.locator('.count.is-show').waitFor({ timeout: 10000 });
  await showSign(page, 7);
  await expect(page.locator('.status')).toHaveText(/You showed 7/, { timeout: 10000 });
  await setHands(page);
  if ((await turn(page)) !== 'ball') return;
  // a ball: its result line, every 50 ms until the next "Show!"
  await page.locator('.count.is-show').waitFor({ timeout: 10000 });
  await showSign(page, 3);
  await expect(page.locator('.status')).toHaveText(/^You 3, computer \d+\./, { timeout: 10000 });
  await setHands(page);
  const lines = await page.evaluate(() => new Promise((done) => {
    const seen = [];
    const t = setInterval(() => {
      const line = document.querySelector('.status').textContent;
      if (document.querySelector('.count.is-show') || /now\.$/.test(line) || seen.length > 200) { clearInterval(t); done(seen); return; }
      seen.push(line);
    }, 50);
  }));
  expect(lines.length).toBeGreaterThan(20); // more than a second
  for (const l of lines) expect(l).toMatch(/^You 3, computer \d+\.|innings|target/);
  // tap: the ball's result stays while the next ball waits
  await mode(page, 'Tap');
  await turn(page);
  await page.keyboard.press('2');
  await expect(page.locator('.status')).toHaveText(/You 2, computer \d+\./);
  await turn(page);
  await page.waitForTimeout(1500);
  await expect(page.locator('.status')).toHaveText(/You 2, computer \d+\./);
});
