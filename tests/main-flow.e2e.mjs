import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.VITE_TEST_PORT || 5174);
const origin = `http://127.0.0.1:${port}`;

async function waitForServer(server, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Vite exited early (${server.exitCode})`);
    try {
      const response = await fetch(origin);
      if (response.ok) return;
    } catch {
      // Vite is still starting.
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 100));
  }
  throw new Error(`Vite did not start at ${origin}`);
}

test('YOLO tick keeps session, calibration, pause, resume and break countdown working', {
  timeout: 45_000,
}, async () => {
  const mainSource = await readFile(resolve(root, 'src/main.ts'), 'utf8');
  assert.match(mainSource, /landmarkers\.detect\(els\.video\)/, 'tick should synchronously read the latest YOLO result');
  assert.doesNotMatch(mainSource, /landmarkers\.detect\(els\.video\s*,/, 'tick should not pass MediaPipe timestamps');
  assert.doesNotMatch(mainSource, /raw\.fps\s*[<>]=?/, 'tick should not gate metrics on a blink frame-rate threshold');

  const server = spawn(process.execPath, [
    resolve(root, 'node_modules/vite/bin/vite.js'),
    '--host', '127.0.0.1', '--port', String(port), '--strictPort',
  ], {
    cwd: root,
    stdio: 'ignore',
    env: process.env,
  });
  let browser;
  try {
    await waitForServer(server);
    browser = await chromium.launch({
      headless: true,
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const browserErrors = [];
    const postBodies = [];
    let configPatched = false;

    page.on('pageerror', (error) => browserErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') browserErrors.push(message.text());
    });

    let keypoints = [
      [320, 140, 0.99], [300, 120, 0.99], [340, 120, 0.99], [280, 130, 0.99], [360, 130, 0.99],
      [220, 250, 0.99], [420, 250, 0.99], [190, 290, 0.9], [450, 290, 0.9], [170, 340, 0.9],
      [470, 340, 0.9], [250, 390, 0.99], [390, 390, 0.99], [250, 430, 0.9], [390, 430, 0.9],
      [250, 470, 0.9], [390, 470, 0.9],
    ];

    // Accelerate only the timer constants in this test response; production values stay unchanged.
    await page.route('**/src/config.ts*', async (route) => {
      const response = await route.fetch();
      let body = await response.text();
      const interval = /LOOK_AWAY_INTERVAL_MIN\s*=\s*20\b/;
      const breakLength = /LOOK_AWAY_BREAK_MS\s*=\s*(?:2e4|20000)\b/;
      assert.match(body, interval, 'test should locate the screen-time interval constant');
      assert.match(body, breakLength, 'test should locate the break duration constant');
      body = body.replace(interval, 'LOOK_AWAY_INTERVAL_MIN = 0.2');
      body = body.replace(breakLength, 'LOOK_AWAY_BREAK_MS = 4000');
      configPatched = true;
      await route.fulfill({ response, body });
    });

    await page.route('**/healthz', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ model_loaded: true }),
    }));
    await page.route('**/detect**', async (route) => {
      if (route.request().method() === 'POST') {
        postBodies.push({
          url: route.request().url(),
          type: route.request().headers()['content-type'],
          bytes: route.request().postDataBuffer() ?? Buffer.alloc(0),
        });
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          keypoints, box: [160, 80, 480, 479], person_confidence: 0.99,
          width: 640, height: 480, fps: 8, cached: false,
        }),
      });
    });

    await page.goto(origin, { waitUntil: 'networkidle' });
    await page.locator('#start').click();
    await page.waitForFunction(() => document.querySelector('#fps')?.textContent?.includes('YOLO'), null, {
      timeout: 12_000,
    });
    assert.match(await page.locator('#fps').textContent(), /8\.0 fps/, 'server inference FPS should be shown');
    const video = await page.locator('#video').evaluate((element) => ({
      readyState: element.readyState,
      width: element.videoWidth,
      height: element.videoHeight,
    }));
    assert.ok(video.readyState >= 2 && video.width > 0 && video.height > 0, 'fake camera stream should be active');

    await page.locator('#calibrate').click();
    await page.waitForFunction(
      () => document.querySelector('#log')?.textContent?.includes('اكتملت المعايرة'),
      null,
      { timeout: 9_000 },
    );
    const calibrationLog = await page.locator('#log').textContent();
    assert.match(calibrationLog, /اكتملت المعايرة/);

    await page.locator('#start').click();
    await page.waitForFunction(
      () => document.querySelector('#status')?.textContent?.includes('موقوف مؤقتًا'),
      null,
      { timeout: 3_000 },
    );
    assert.equal(await page.locator('#calibrate').isDisabled(), true, 'calibration should be disabled while paused');
    assert.equal(
      await page.locator('#video').evaluate((element) => element.srcObject === null),
      true,
      'pause should release the camera stream',
    );

    // Move the head down after calibration. The next frame uploads should include the active alert.
    keypoints = keypoints.map(([x, y, confidence], index) =>
      index <= 4 ? [x, y + 70, confidence] : [x, y, confidence],
    );
    await page.locator('#start').click();
    const alertDeadline = Date.now() + 11_000;
    while (!postBodies.some((post) => new URL(post.url).searchParams.get('alert')?.split(',').includes('slouch'))) {
      if (Date.now() >= alertDeadline) {
        throw new Error('Active slouch was not included in any /detect?alert=... request. Status=' + await page.locator('#status').textContent() + '; log=' + await page.locator('#log').textContent() + '; uploads=' + postBodies.slice(-12).map((post) => post.url).join(' | '));
      }
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 100));
    }
    await page.waitForFunction(() => {
      const alert = document.querySelector('#stage-alert');
      return alert && !alert.hidden && alert.classList.contains('stage__alert--break');
    }, null, { timeout: 16_000 });
    const breakStart = await page.locator('#stage-alert').textContent();
    await page.waitForFunction(
      () => document.querySelector('#stage-alert')?.textContent?.includes('3'),
      null,
      { timeout: 2_500 },
    );
    const breakTick = await page.locator('#stage-alert').textContent();
    assert.match(breakStart, /4/, 'break should begin with four seconds in the accelerated test');
    assert.match(breakTick, /3/, 'break countdown should advance on subsequent ticks');

    await page.locator('#start').click();
    assert.equal(await page.locator('#status').textContent(), 'موقوف مؤقتًا');
    assert.equal(configPatched, true, 'test timer constants should be applied');
    assert.ok(postBodies.length >= 3, 'multiple frames should be submitted');
    assert.ok(
      postBodies.some((post) => new URL(post.url).searchParams.get('alert')?.includes('slouch')),
      'active posture alerts should be sent to Flask for CSV reporting',
    );
    for (const post of postBodies) {
      assert.equal(post.type, 'image/jpeg');
      assert.ok(post.bytes.length > 100, 'JPEG frame body should not be empty');
      assert.deepEqual([...post.bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], 'frame body should be a JPEG');
    }
    assert.deepEqual(browserErrors, [], 'browser should run without console or page errors');
  } finally {
    await browser?.close();
    if (server.exitCode === null) {
      server.kill('SIGTERM');
      await new Promise((resolveExit) => {
        const timeout = setTimeout(() => {
          server.kill('SIGKILL');
          resolveExit();
        }, 3_000);
        server.once('exit', () => {
          clearTimeout(timeout);
          resolveExit();
        });
      });
    }
  }
});
