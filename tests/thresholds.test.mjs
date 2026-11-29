import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

// Load the real TypeScript modules using Node's type transform so the judge state machine is
// exercised directly without introducing a separate test runtime or changing production exports.
const tempDir = mkdtempSync(join(tmpdir(), 'upright-thresholds-'));
for (const name of ['config', 'signals', 'metrics', 'judge']) {
  const source = readFileSync(new URL(`../src/${name}.ts`, import.meta.url), 'utf8')
    .replace(/from (['"])(\.\/[^'"]+)\1/g, (_match, quote, specifier) =>
      `from ${quote}${specifier}.mjs${quote}`);
  writeFileSync(join(tempDir, `${name}.mjs`), stripTypeScriptTypes(source, { mode: 'transform' }));
}
const [{ RULES, SLOUCH_TORSO_DROP, SLOUCH_NOSE_DROP, SIDE_LEAN_TILT_DEG, SIDE_LEAN_LATERAL },
  { computeMetrics }, { PostureJudge }] = await Promise.all([
  import(pathToFileURL(join(tempDir, 'config.mjs'))),
  import(pathToFileURL(join(tempDir, 'metrics.mjs'))),
  import(pathToFileURL(join(tempDir, 'judge.mjs'))),
]);
rmSync(tempDir, { recursive: true, force: true });

const WIDTH = 640;
const HEIGHT = 480;
const BASE_POINTS = [
  [320, 160, 0.99], [300, 140, 0.99], [340, 140, 0.99],
  [280, 150, 0.99], [360, 150, 0.99], [220, 260, 0.99],
  [420, 260, 0.99], [190, 300, 0.9], [450, 300, 0.9],
  [170, 350, 0.9], [470, 350, 0.9], [250, 400, 0.99],
  [390, 400, 0.99], [250, 440, 0.9], [390, 440, 0.9],
  [250, 470, 0.9], [390, 470, 0.9],
];

function detection(points = BASE_POINTS) {
  return {
    keypoints: points.map((point) => [...point]),
    box: [160, 80, 480, 479],
    person_confidence: 0.99,
    width: WIDTH,
    height: HEIGHT,
    fps: 8,
    cached: false,
  };
}

function frame(points = BASE_POINTS) {
  return computeMetrics(detection(points), WIDTH, HEIGHT);
}

function normalFrame(tick) {
  const points = BASE_POINTS.map((point) => [...point]);
  const phase = tick * 0.11;
  const headX = Math.sin(phase) * 1.5;
  const headY = Math.sin(phase * 0.73) * 2.5;
  const shoulderY = Math.cos(phase * 0.61) * 2;
  const shoulderRoll = Math.sin(phase * 0.41) * 2.2;
  const shoulderX = Math.cos(phase * 0.53) * 1.2;

  for (const index of [0, 1, 2, 3, 4]) {
    points[index][0] += headX;
    points[index][1] += headY;
  }
  points[5][0] -= shoulderX;
  points[6][0] += shoulderX;
  points[5][1] += shoulderY - shoulderRoll / 2;
  points[6][1] += shoulderY + shoulderRoll / 2;
  points[11][1] += shoulderY + 1;
  points[12][1] += shoulderY + 1;
  return frame(points);
}

function baselineFrom(metrics) {
  return {
    ipd: metrics.ipd,
    pitch: metrics.pitch,
    roll: metrics.roll,
    noseY: metrics.noseY,
    faceHeight: metrics.faceHeight,
    shoulders: metrics.shoulders,
    createdAt: 0,
  };
}

function judgeFor(base) {
  return new PostureJudge(base, RULES, 'normal');
}

function run(judge, metrics, start, duration, step = 120) {
  let verdict;
  for (let now = start; now <= start + duration; now += step) {
    verdict = judge.update(metrics(now), now);
  }
  return verdict;
}

test('YOLO scalar thresholds use calibrated relative posture deltas', () => {
  assert.equal(SLOUCH_TORSO_DROP, 0.16);
  assert.equal(SLOUCH_NOSE_DROP, 0.5);
  assert.equal(SIDE_LEAN_TILT_DEG, 16);
  assert.equal(SIDE_LEAN_LATERAL, 0.2);
  assert.deepEqual(
    { enter: RULES.slouch.enter, exit: RULES.slouch.exit, enterMs: RULES.slouch.enterMs, exitMs: RULES.slouch.exitMs },
    { enter: 1, exit: 0.5, enterMs: 3000, exitMs: 1500 },
  );
  assert.deepEqual(
    { enter: RULES.sideLean.enter, exit: RULES.sideLean.exit, enterMs: RULES.sideLean.enterMs, exitMs: RULES.sideLean.exitMs },
    { enter: 1, exit: 0.5, enterMs: 8000, exitMs: 1500 },
  );
});

test('normal seated keypoint jitter does not alarm during a two-minute session', () => {
  const base = baselineFrom(frame());
  const judge = judgeFor(base);
  let alarms = 0;
  let last = null;

  for (let tick = 0; tick <= 1000; tick += 1) {
    last = judge.update(normalFrame(tick), tick * 120);
    if (last.alarm) alarms += 1;
  }

  assert.equal(alarms, 0, 'normal posture must remain below every alarm threshold for 120 seconds');
  assert.equal(last.issues.blink.value, null, 'blink remains unavailable with COCO-17');
});

test('normal nose and eye jitter stays quiet when shoulders are not detected', () => {
  const noShoulders = BASE_POINTS.map((point) => [...point]);
  noShoulders[5][2] = 0.1;
  noShoulders[6][2] = 0.1;
  const base = baselineFrom(frame(noShoulders));
  const judge = judgeFor(base);
  let alarms = 0;

  for (let tick = 0; tick <= 1000; tick += 1) {
    const points = noShoulders.map((point) => [...point]);
    const phase = tick * 0.11;
    const headX = Math.sin(phase) * 1.5;
    const headY = Math.sin(phase * 0.73) * 2.5;
    for (const index of [0, 1, 2, 3, 4]) {
      points[index][0] += headX;
      points[index][1] += headY;
    }
    if (judge.update(frame(points), tick * 120).alarm) alarms += 1;
  }

  assert.equal(alarms, 0, 'nose fallback must not alarm during 120 seconds of small head motion');
});

test('sustained head drop crosses the YOLO torso-ratio threshold after the existing dwell', () => {
  const base = baselineFrom(frame());
  const judge = judgeFor(base);
  const slouched = BASE_POINTS.map((point) => [...point]);
  for (const index of [0, 1, 2, 3, 4]) slouched[index][1] += 19;

  const verdict = run(judge, () => frame(slouched), 0, 7000);
  assert.equal(verdict.issues.slouch.active, true);
});

test('nose-only slouch fallback crosses its threshold when shoulders are unavailable', () => {
  const withoutShoulders = BASE_POINTS.map((point) => [...point]);
  withoutShoulders[5][2] = 0.1;
  withoutShoulders[6][2] = 0.1;
  const baseFrame = frame(withoutShoulders);
  assert.equal(baseFrame.shoulders, null);
  const judge = judgeFor(baselineFrom(baseFrame));

  const noseDown = withoutShoulders.map((point) => [...point]);
  noseDown[0][1] += 24;
  const verdict = run(judge, () => frame(noseDown), 0, 7000);
  assert.equal(verdict.issues.slouch.active, true);
});

test('sustained shoulder roll and lateral head displacement trigger side-lean after dwell', () => {
  const base = baselineFrom(frame());

  const tilted = BASE_POINTS.map((point) => [...point]);
  tilted[5][1] -= 40;
  tilted[6][1] += 40;
  const tiltVerdict = run(judgeFor(base), () => frame(tilted), 0, 12_000);
  assert.equal(tiltVerdict.issues.sideLean.active, true);

  const shiftedHead = BASE_POINTS.map((point) => [...point]);
  for (const index of [0, 1, 2, 3, 4]) shiftedHead[index][0] += 45;
  const lateralVerdict = run(judgeFor(base), () => frame(shiftedHead), 0, 12_000);
  assert.equal(lateralVerdict.issues.sideLean.active, true);
});
