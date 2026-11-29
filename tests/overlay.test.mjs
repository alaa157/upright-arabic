import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Compile the real overlay module for Node. Its only runtime browser dependency is the canvas
// context, which the tests replace with a recording canvas.
const source = readFileSync(new URL('../src/overlay.ts', import.meta.url), 'utf8')
  .replace("import { t } from './i18n';", "const t = (key) => key;");
const tempDir = mkdtempSync(join(tmpdir(), 'upright-overlay-test-'));
const tempModule = join(tempDir, 'overlay.ts');
writeFileSync(tempModule, source);
const { Overlay } = await import(pathToFileURL(tempModule).href);
rmSync(tempDir, { recursive: true, force: true });

function recordingCanvas(width = 640, height = 480) {
  const commands = [];
  const ctx = {
    clearRect: (...args) => commands.push(['clearRect', ...args]),
    beginPath: () => commands.push(['beginPath']),
    moveTo: (...args) => commands.push(['moveTo', ...args]),
    lineTo: (...args) => commands.push(['lineTo', ...args]),
    stroke() { commands.push(['stroke', this.strokeStyle]); },
    arc: (...args) => commands.push(['arc', ...args]),
    fill() { commands.push(['fill', this.fillStyle]); },
    save: () => commands.push(['save']),
    translate: (...args) => commands.push(['translate', ...args]),
    scale: (...args) => commands.push(['scale', ...args]),
    fillText: (...args) => commands.push(['fillText', ...args]),
    restore: () => commands.push(['restore']),
  };
  return {
    canvas: { width, height, getContext: () => ctx },
    commands,
  };
}

function metrics(overrides = {}) {
  return {
    points: Array.from({ length: 17 }, (_, index) => ({
      x: 20 + index * 13,
      y: 30 + index * 7,
    })).map((point, index) => Object.hasOwn(overrides, index) ? overrides[index] : point),
  };
}

test('draws the complete COCO-17 skeleton and every visible keypoint in video pixels', () => {
  const { canvas, commands } = recordingCanvas();
  new Overlay(canvas).draw(metrics(), null);

  const lines = commands.filter(([name]) => name === 'lineTo');
  const dots = commands.filter(([name]) => name === 'arc');
  assert.equal(lines.length, 16, 'COCO-17 skeleton has 16 edges');
  assert.equal(dots.length, 17, 'every COCO keypoint should be visible');
  assert.deepEqual(commands.find(([name]) => name === 'moveTo'), ['moveTo', 20, 30]);
  assert.deepEqual(commands.find(([name]) => name === 'lineTo'), ['lineTo', 33, 37]);
  assert.ok(commands.filter(([name]) => name === 'stroke').every(([, color]) => color === '#3ddc84'));
  assert.ok(commands.filter(([name]) => name === 'fill').every(([, color]) => color === '#3ddc84'));
  assert.equal(commands.some(([name]) => name === 'fillText'), false);
});

test('skips edges that need missing points and labels missing shoulders', () => {
  const { canvas, commands } = recordingCanvas();
  const points = metrics({ 5: null, 6: null, 9: null });
  new Overlay(canvas).draw(points, null);

  const dots = commands.filter(([name]) => name === 'arc');
  const lines = commands.filter(([name]) => name === 'lineTo');
  assert.equal(dots.length, 14);
  assert.equal(lines.length, 10);
  assert.ok(commands.some(([name, label]) => name === 'fillText' && label === 'shouldersHidden'));
  assert.ok(commands.some(([name]) => name === 'save'));
  assert.ok(commands.some(([name]) => name === 'restore'));
});

test('uses alarm styling for the detected skeleton when any issue is active', () => {
  const { canvas, commands } = recordingCanvas();
  new Overlay(canvas).draw(metrics(), { issues: { slouch: { active: true } } });

  assert.ok(commands.filter(([name]) => name === 'stroke').every(([, color]) => color === '#ff4d4f'));
  assert.ok(commands.filter(([name]) => name === 'fill').every(([, color]) => color === '#ff4d4f'));
});

test('clears stale drawings when a frame has no metrics', () => {
  const { canvas, commands } = recordingCanvas();
  new Overlay(canvas).draw(null, null);

  assert.deepEqual(commands, [['clearRect', 0, 0, 640, 480]]);
});

