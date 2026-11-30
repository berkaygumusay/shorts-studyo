// Offline geometry tests: node --test animasyon/araclar/tests/
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { checkBoxes } from '../textcheck.mjs';

const box = (id, x0, y0, x1, y1, pass = false) => ({ id, x0, y0, x1, y1, pass });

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
