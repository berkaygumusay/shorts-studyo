import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sigdir } from './metin.js';
import { drawProgram } from './marka.js';

const measure = (text, size, letterSpacing) =>
  text.length * size * 0.5 + (text.length - 1) * letterSpacing;

test('sigdir wraps between words before shrinking the font', () => {
  const block = sigdir({}, 'GOOD NIGHT', { width: 320, height: 250 }, { maxPx: 100, minPx: 72, measure });
  assert.deepEqual(block.rows, ['GOOD', 'NIGHT']);
  assert.equal(block.size, 100);
  assert.equal(block.letterSpacing, 0);
});

test('sigdir shrinks a single long word without splitting it', () => {
  const word = 'EXTRAORDINARY';
  const block = sigdir({}, word, { width: 520, height: 300 }, { maxPx: 100, minPx: 72, measure });
  assert.deepEqual(block.rows, [word]);
  assert.equal(block.size, 80);
  assert.equal(block.letterSpacing, 0);
});

test('sigdir tightens letter spacing at minPx and preserves the whole word', () => {
  const word = 'EXTRAORDINARY';
  const block = sigdir({}, word, { width: 420, height: 100 }, { maxPx: 100, minPx: 72, measure });
  assert.deepEqual(block.rows, [word]);
  assert.equal(block.size, 72);
  assert.ok(block.letterSpacing < 0);
  assert.ok(measure(word, block.size, block.letterSpacing) <= 420);
});

test('program badge keeps at least 36px of actual corner ink and sizes the box to the label', () => {
  const rects = [];
  const ctx = {
    save() {}, restore() {}, fillText() {},
    fillRect(...rect) { rects.push(rect); },
    measureText(label) {
      const size = Number(this.font.match(/([\d.]+)px/)[1]);
      const width = label.length * size * 0.55;
      return { width, actualBoundingBoxLeft: width / 2, actualBoundingBoxRight: width / 2,
        actualBoundingBoxAscent: size * 0.5, actualBoundingBoxDescent: size * 0.2 };
    },
  };
  const bounds = { x0: 60, x1: 940, y0: 250 };
  drawProgram(ctx, 'SHORT', { programProgress: 0 }, bounds, 1080);
  const corner = drawProgram(ctx, 'SHORT', { programProgress: 1 }, bounds, 1080);
  drawProgram(ctx, 'LONG LABEL', { programProgress: 1 }, bounds, 1080);
  assert.ok(Math.abs(rects[0][3] - 64) <= 2);
  assert.ok(corner.y1 - corner.y0 >= 36);
  assert.equal(rects[1][0], bounds.x0);
  assert.ok(rects[1][2] > corner.x1 - corner.x0);
  assert.ok(rects[1][2] < rects[2][2]);
});
