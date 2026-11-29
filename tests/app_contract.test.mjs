import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

test('Arabic interface declares RTL and all 109 translation entries', () => {
  const html = read('index.html');
  const i18n = read('src/i18n.ts');
  assert.match(html, /<html lang="ar" dir="rtl">/);
  assert.match(html, /<title>مظبوط — خليك قاعد مظبوط<\/title>/);
  assert.match(html, /data-i18n="brand">مظبوط<\/span>/);
  assert.doesNotMatch(html, /منتصب|أوبرايت/);
  assert.match(i18n, /brand: 'مظبوط'/);
  assert.match(i18n, /tagline: 'خليك قاعد مظبوط'/);
  assert.match(html, /property="og:site_name" content="مظبوط"/);
  assert.match(html, /\"name\": \"مظبوط\"/);
  assert.equal(JSON.parse(read('package.json')).name, 'mazboot');
  const report = read('scripts/session_report.py');
  assert.match(report, /مظبوط — تقرير الجلسة/);
  assert.doesNotMatch(report, /منتصب/);
  const start = i18n.indexOf('const ar = {');
  const end = i18n.indexOf('} as const;', start);
  assert.ok(start >= 0 && end > start, 'translation object should remain explicit');
  const keys = i18n.slice(start, end).split('\n').filter((line) => /^  [A-Za-z][\w]*:/.test(line));
  assert.equal(keys.length, 109);
});

test('active posture alerts are sent with detector frames for session reporting', () => {
  const main = read('src/main.ts');
  const detector = read('src/landmarkers.ts');
  const server = read('server.py');
  assert.match(main, /landmarkers\.setAlerts\([\s\S]*verdict\.issues\[issue\]\.active/);
  assert.match(detector, /setAlerts\(issues: readonly Issue\[\]\)/);
  assert.match(detector, /\?alert=' \+ encodeURIComponent\(this\.activeAlerts\.join\(','\)\)/);
  assert.match(server, /ALERT_PATTERN = re\.compile\(r"\^\[A-Za-z0-9_,\]\{0,128\}\$"\)/);
  const report = read('scripts/session_report.py');
  assert.match(report, /"headDown": "الرأس منخفض"/);
  assert.match(report, /"lookAway": "تذكير بالنظر بعيدًا"/);
});

test('theme and floating-window controls remain wired into the interface', () => {
  const html = read('index.html');
  const main = read('src/main.ts');
  const theme = read('src/theme.ts');
  const pip = read('src/pip.ts');
  assert.match(html, /id="theme"/);
  assert.match(html, /id="pip"/);
  assert.match(main, /initTheme\(els\.theme\)/);
  assert.match(main, /openPip\(els\.panel/);
  assert.match(theme, /localStorage\.setItem\(STORAGE_KEY, current\)/);
  assert.match(pip, /requestWindow\(/);
});

test('the shipped UI contains no repository links', () => {
  const files = [
    'index.html',
    ...readdirSync(new URL('src/', root)).filter((name) => name.endsWith('.ts')).map((name) => join('src', name)),
    ...readdirSync(new URL('public/', root)).filter((name) => name.endsWith('.svg') || name.endsWith('.html')).map((name) => join('public', name)),
  ];
  for (const file of files) assert.doesNotMatch(read(file), /github\.com/i, `${file} must not link to GitHub`);
});
