import assert from 'node:assert/strict';
import test from 'node:test';

import { computeMetrics } from '../src/metrics.ts';
import { computeSignals } from '../src/signals.ts';

const WIDTH = 640;
const HEIGHT = 480;

function frame(overrides = {}) {
  const keypoints = [
    [320, 160, 0.99], // 0 nose
    [300, 140, 0.99], // 1 left eye
    [340, 140, 0.99], // 2 right eye
    [280, 150, 0.99], // 3 left ear
    [360, 150, 0.99], // 4 right ear
    [220, 260, 0.99], // 5 left shoulder
    [420, 260, 0.99], // 6 right shoulder
    [190, 300, 0.9],  // 7 left elbow
    [450, 300, 0.9],  // 8 right elbow
    [170, 350, 0.9],  // 9 left wrist
    [470, 350, 0.9],  // 10 right wrist
    [250, 400, 0.99], // 11 left hip
    [390, 400, 0.99], // 12 right hip
    [250, 440, 0.9],  // 13 left knee
    [390, 440, 0.9],  // 14 right knee
    [250, 470, 0.9],  // 15 left ankle
    [390, 470, 0.9],  // 16 right ankle
  ];
  for (const [index, point] of Object.entries(overrides)) keypoints[Number(index)] = [...point];
  return {
    keypoints,
    box: [160, 80, 480, 479],
    person_confidence: 0.99,
    width: WIDTH,
    height: HEIGHT,
    fps: 8,
    cached: false,
  };
}

function assertFiniteBounded(metrics, width = WIDTH, height = HEIGHT) {
  assert.ok(metrics);
  const scalars = [
    metrics.ipd,
    metrics.pitch,
    metrics.roll,
    metrics.noseY,
    metrics.faceHeight,
    ...(metrics.shoulders ? Object.values(metrics.shoulders) : []),
  ].filter((value) => typeof value === 'number');
  for (const value of scalars) assert.ok(Number.isFinite(value), 'metric must be finite');
  assert.ok(metrics.ipd > 0 && metrics.ipd <= Math.hypot(width, height));
  assert.ok(metrics.roll >= -90 && metrics.roll <= 90);
  assert.ok(metrics.pitch === null || (metrics.pitch >= -90 && metrics.pitch <= 90));
  assert.ok(metrics.noseY >= 0 && metrics.noseY <= height);
  assert.ok(metrics.faceHeight > 0 && metrics.faceHeight <= Math.hypot(width, height));
}

test('maps COCO-17 eye, ear, shoulder and hip indices into video pixels', () => {
  const metrics = computeMetrics(frame(), WIDTH, HEIGHT);
  assertFiniteBounded(metrics);
  assert.equal(metrics.ipd, 40);
  assert.equal(metrics.roll, 0);
  assert.equal(metrics.shoulders.width, 200);
  assert.equal(metrics.shoulders.midY, 260);
  assert.equal(metrics.shoulders.headY, 150);
  assert.equal(metrics.shoulders.usesEars, true);
  assert.equal(metrics.shoulders.lateral, 0);
  assert.equal(metrics.shoulders.headForward, 0.2);
  assert.equal(metrics.faceHeight, 100);
  assert.deepEqual(metrics.points[11], { x: 250, y: 400 });
  assert.deepEqual(metrics.points[12], { x: 390, y: 400 });
  assert.equal(metrics.eyeClosed, null);
});

test('scale changes preserve scale-free posture measurements', () => {
  const metrics = computeMetrics(frame(), WIDTH * 2, HEIGHT * 2);
  assertFiniteBounded(metrics, WIDTH * 2, HEIGHT * 2);
  assert.equal(metrics.ipd, 80);
  assert.equal(metrics.shoulders.width, 400);
  assert.equal(metrics.shoulders.torsoRatio, 0.55);
  assert.equal(metrics.shoulders.headForward, 0.2);
  assert.equal(metrics.shoulders.lateral, 0);
  assert.equal(metrics.roll, 0);
});

test('portable posture signals remain finite against a calibrated baseline', () => {
  const baselineMetrics = computeMetrics(frame(), WIDTH, HEIGHT);
  const currentMetrics = computeMetrics(frame({
    0: [320, 175, 0.99],
    1: [295, 145, 0.99],
    2: [345, 145, 0.99],
    5: [225, 270, 0.99],
    6: [415, 280, 0.99],
    11: [255, 405, 0.99],
    12: [385, 405, 0.99],
  }), WIDTH, HEIGHT);

  const baseline = {
    ipd: baselineMetrics.ipd,
    pitch: baselineMetrics.pitch,
    roll: baselineMetrics.roll,
    noseY: baselineMetrics.noseY,
    faceHeight: baselineMetrics.faceHeight,
    shoulders: baselineMetrics.shoulders,
    createdAt: Date.now(),
  };
  const signals = computeSignals(currentMetrics, baseline);
  const portable = [
    signals.closer,                         // tooClose
    signals.rollDelta,                      // headTilt
    signals.shoulders.headForward,           // headForward
    signals.shoulders.torsoDrop,             // slouch
    signals.shoulders.shoulderRise,          // shrug
    signals.shoulders.headRise,              // shrug head compensation
    signals.shoulders.tiltDelta,             // sideLean
    signals.shoulders.lateralDelta,          // sideLean
  ];
  for (const value of portable) assert.ok(Number.isFinite(value));
  assert.ok(signals.closer > 0);
  assert.ok(signals.pitchDown === null || Number.isFinite(signals.pitchDown));
});

test('low-confidence or out-of-frame face points do not create synthetic metrics', () => {
  assert.equal(computeMetrics(frame({ 1: [300, 140, 0.49] }), WIDTH, HEIGHT), null);
  assert.equal(computeMetrics(frame({ 2: [700, 140, 0.99] }), WIDTH, HEIGHT), null);
  assert.equal(computeMetrics(frame({ 0: [-1, 160, 0.99] }), WIDTH, HEIGHT), null);
  const withBadHip = computeMetrics(frame({ 11: [250, Number.NaN, 0.99] }), WIDTH, HEIGHT);
  assertFiniteBounded(withBadHip);
  assert.equal(withBadHip.points[11], null);
});

test('missing ears yields the documented nose fallback and nullable pitch', () => {
  const metrics = computeMetrics(frame({
    3: [280, 150, 0.1],
    4: [360, 150, 0.1],
  }), WIDTH, HEIGHT);
  assertFiniteBounded(metrics);
  assert.equal(metrics.pitch, null);
  assert.equal(metrics.shoulders.usesEars, false);
  assert.equal(metrics.shoulders.headY, metrics.noseY);
});

test('missing shoulders uses a face-height fallback without synthetic shoulder signals', () => {
  const metrics = computeMetrics(frame({
    5: [220, 260, 0.1],
    6: [420, 260, 0.1],
  }), WIDTH, HEIGHT);
  assertFiniteBounded(metrics);
  assert.equal(metrics.shoulders, null);
  assert.equal(metrics.pitch, null);
  assert.equal(metrics.faceHeight, 2 * Math.hypot(0, 10));
});

test('empty frames and invalid dimensions return no metrics', () => {
  assert.equal(computeMetrics({ ...frame(), keypoints: [] }, WIDTH, HEIGHT), null);
  assert.equal(computeMetrics(frame(), 0, HEIGHT), null);
  assert.equal(computeMetrics({ ...frame(), width: 0 }, WIDTH, HEIGHT), null);
});
