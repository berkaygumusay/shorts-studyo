// Offline geometry tests: node --test animasyon/araclar/tests/
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { checkBoxes as inspect, loadProfile, ocrKareleri } from '../textcheck.mjs';

const box = (id, x0, y0, x1, y1, pass = false) => ({ id, x0, y0, x1, y1, pass });
const shorts = loadProfile(fileURLToPath(new URL('../../sablon/', import.meta.url)));
const checkBoxes = (boxes) => inspect(boxes, shorts);

test('the episode profile controls geometry in the same checker', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bid-boxes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'bolum.json'), JSON.stringify({ profil: 'animasyon/profiller/reels-tr.json' }));
  const turkish = loadProfile(dir);
  const lower = box('line', 60, 1490, 940, 1700);
  assert.deepEqual(inspect([lower], turkish).safe, []);
  assert.deepEqual(inspect([lower], shorts).safe, ['line']);
});

test('safe-area edges are inclusive, exempt boxes still count toward area', () => {
  const frame = checkBoxes([box('line', 60, 250, 940, 1480), box('extra', 0, 0, 5, 10, true)]);
  assert.deepEqual(frame.safe, []);
  assert.equal(frame.area, (880 * 1230 + 50) / (1080 * 1920));
  assert.deepEqual(checkBoxes([box('line', 59, 250, 941, 1481)]).safe, ['line']);
});

test('prog cannot extend beyond the frame even if it passes the safe area rule', () => {
  assert.deepEqual(checkBoxes([box('prog', 0, 0, 1080, 1920, true)]).frame, []);
  assert.deepEqual(checkBoxes([box('prog', 0, 0, 1081, 1920, true)]).frame, ['prog']);
});

test('overlap includes exempt text and has a four-pixel tolerance', () => {
  const first = box('first', 100, 260, 200, 300);
  assert.deepEqual(checkBoxes([first, box('second', 196, 260, 250, 300, true)]).over, []);
  assert.deepEqual(checkBoxes([first, box('second', 195, 260, 250, 300, true)]).over, [['first', 'second']]);
});

test('CLI help and missing arguments exit 2 without opening a browser', () => {
  const script = fileURLToPath(new URL('../textcheck.mjs', import.meta.url));
  for (const args of [[], ['--help']]) {
    const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stdout + result.stderr, /usage|kullanım/i);
  }
});

test('bindirme OCR her anlatım satırının orta karesini ve kararlı kapanışı seçer', () => {
  const schedule = { dur: 5, fade: { t1: 4.2 }, lines: [
    { t0: 0.1, t1: 1.6 }, { t0: 1.6, t1: 1.6333333333333333 }, { t0: 1.6333333333333333, t1: 3.5 },
  ] };
  assert.deepEqual(ocrKareleri(schedule, 30), [26, 48, 77, 141]);
});
