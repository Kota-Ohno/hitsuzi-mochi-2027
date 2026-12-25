import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const roundName = process.argv[2] || 'round-00';
const url = process.env.GAME_URL || 'http://127.0.0.1:5173';
const outDir = path.resolve(process.cwd(), 'uiux_shots', roundName);
fs.mkdirSync(outDir, { recursive: true });

const chromePath = fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const errors = [];

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
  ],
});

async function waitFrames(page, ms = 450) {
  await page.waitForTimeout(ms);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}

try {
  // ---- Desktop 1600x900 ----
  const context = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`[console.error] ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    errors.push(`[pageerror] ${err.message}`);
  });

  await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 });
  await waitFrames(page, 900);

  // 1. Title screen
  await page.screenshot({ path: path.join(outDir, '01_title.png') });
  console.log('Saved 01_title.png');

  // Verify real 1-click Start -> Countdown -> Playing transition
  const startTime = Date.now();
  await page.click('#btn-start', { force: true });
  await page.waitForFunction(
    () => window.__MOCHI_DEBUG__?.getSnapshot().phase === 'playing',
    { timeout: 6000 },
  );
  const countdownMs = Date.now() - startTime;
  console.log(`Metric: Title -> Playing countdown took ${countdownMs} ms (1 click)`);

  // Test real keyboard input during playing
  await page.keyboard.press('KeyA');
  await page.waitForTimeout(120);
  await page.keyboard.press('KeyD');
  await page.waitForTimeout(120);

  // 2. Playing (Pound approaching sweet spot)
  await page.evaluate(() => {
    window.__MOCHI_DEBUG__.forceState({
      phase: 'playing',
      timeLeft: 32.4,
      score: 4820,
      combo: 14,
      maxCombo: 14,
      perfectCount: 11,
      goodCount: 3,
      totalHits: 14,
      feverGauge: 64,
      beatProgress: 0.78,
      actions: [
        { action: 'pound', isGolden: false },
        { action: 'turn', isGolden: false },
        { action: 'pound', isGolden: true },
      ],
    });
    window.__MOCHI_DEBUG__.stepFrames(4);
  });
  await waitFrames(page, 260);
  await page.screenshot({ path: path.join(outDir, '02_playing_pound.png') });
  console.log('Saved 02_playing_pound.png');

  // 2b. Playing (EXACT Pound IMPACT frame — proves Kine mallet lands dead-center on squashed mochi!)
  await page.evaluate(() => {
    window.__MOCHI_DEBUG__.forceState({
      phase: 'playing',
      timeLeft: 31.8,
      score: 5120,
      combo: 15,
      maxCombo: 15,
      perfectCount: 12,
      goodCount: 3,
      totalHits: 15,
      feverGauge: 72,
      beatProgress: 0.99,
      actions: [
        { action: 'pound', isGolden: false },
        { action: 'turn', isGolden: false },
        { action: 'pound', isGolden: true },
      ],
    });
    window.__MOCHI_DEBUG__.simulateHit('pound', false);
    window.__MOCHI_DEBUG__.stepFrames(1);
  });
  await page.screenshot({ path: path.join(outDir, '02b_playing_pound_impact.png') });
  console.log('Saved 02b_playing_pound_impact.png');

  // 3. Playing (Turn hit feedback + particles + judgment text)
  await page.evaluate(() => {
    window.__MOCHI_DEBUG__.forceState({
      phase: 'playing',
      timeLeft: 26.8,
      score: 7640,
      combo: 22,
      maxCombo: 22,
      perfectCount: 18,
      goodCount: 4,
      totalHits: 22,
      feverGauge: 88,
      beatProgress: 0.92,
      actions: [
        { action: 'turn', isGolden: false },
        { action: 'pound', isGolden: true },
        { action: 'turn', isGolden: false },
      ],
    });
    window.__MOCHI_DEBUG__.stepFrames(1);
    window.__MOCHI_DEBUG__.simulateHit('turn', false);
    window.__MOCHI_DEBUG__.stepFrames(1);
  });
  await page.screenshot({ path: path.join(outDir, '03_playing_turn_hit.png') });
  console.log('Saved 03_playing_turn_hit.png');

  // 4. Golden Fever mode (caught mid-celebration with gold text + confetti!)
  await page.evaluate(() => {
    window.__MOCHI_DEBUG__.forceState({
      phase: 'fever',
      timeLeft: 24.5,
      score: 12480,
      combo: 36,
      maxCombo: 36,
      perfectCount: 25,
      goodCount: 4,
      totalHits: 36,
      feverGauge: 100,
      feverTimeLeft: 3.8,
      currentFeverAction: 'pound',
    });
    window.__MOCHI_DEBUG__.stepFrames(2);
    window.__MOCHI_DEBUG__.simulateHit('pound', true);
    window.__MOCHI_DEBUG__.stepFrames(1);
  });
  await page.waitForTimeout(40);
  await page.screenshot({ path: path.join(outDir, '04_fever.png') });
  console.log('Saved 04_fever.png');

  // 5. Result screen (S-rank 3D Golden Kagami Mochi!)
  await page.evaluate(() => {
    window.__MOCHI_DEBUG__.forceState({
      phase: 'result',
      timeLeft: 0,
      score: 19450,
      combo: 0,
      maxCombo: 44,
      perfectCount: 38,
      goodCount: 6,
      totalHits: 58,
      isNewRecord: true,
    });
    window.__MOCHI_DEBUG__.stepFrames(8);
  });
  await waitFrames(page, 500);
  await page.screenshot({ path: path.join(outDir, '05_result.png') });
  console.log('Saved 05_result.png');

  // 5b. Comedic Bonk miss feedback (dizzy stars + light recovery)
  await page.click('#btn-replay', { force: true });
  await page.waitForFunction(
    () => window.__MOCHI_DEBUG__?.getSnapshot().phase === 'countdown',
    { timeout: 3000 },
  );
  console.log('Metric: Result -> Replay transition OK (1 click)');

  await page.evaluate(() => {
    window.__MOCHI_DEBUG__.forceState({
      phase: 'playing',
      timeLeft: 29.0,
      score: 5100,
      combo: 0,
      maxCombo: 15,
      perfectCount: 12,
      goodCount: 3,
      totalHits: 15,
      feverGauge: 52,
      beatProgress: 0.4,
    });
    window.__MOCHI_DEBUG__.simulateBonk();
    window.__MOCHI_DEBUG__.stepFrames(1);
  });
  await page.screenshot({ path: path.join(outDir, '07_playing_bonk.png') });
  console.log('Saved 07_playing_bonk.png');

  await context.close();

  // ---- Mobile Portrait 390x844 ----
  const mobileCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mPage = await mobileCtx.newPage();
  mPage.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`[mobile console.error] ${msg.text()}`);
  });
  mPage.on('pageerror', (err) => {
    errors.push(`[mobile pageerror] ${err.message}`);
  });

  await mPage.goto(url, { waitUntil: 'networkidle', timeout: 20000 });
  await waitFrames(mPage, 500);
  await mPage.evaluate(() => {
    window.__MOCHI_DEBUG__.forceState({
      phase: 'playing',
      timeLeft: 36.2,
      score: 3420,
      combo: 11,
      maxCombo: 11,
      perfectCount: 9,
      goodCount: 2,
      totalHits: 11,
      feverGauge: 58,
      beatProgress: 0.72,
      actions: [
        { action: 'pound', isGolden: true },
        { action: 'turn', isGolden: false },
        { action: 'pound', isGolden: false },
      ],
    });
    window.__MOCHI_DEBUG__.stepFrames(2);
  });
  await mPage.screenshot({ path: path.join(outDir, '06_mobile_playing.png') });
  console.log('Saved 06_mobile_playing.png');

  await mobileCtx.close();
} finally {
  await browser.close();
}

if (errors.length > 0) {
  console.error('BROWSER ERRORS DETECTED:\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`SUCCESS: All 6 screenshots saved to ${outDir} with 0 errors!`);
