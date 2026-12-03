import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_PALETTE as canonical } from '../../../sablon/src/sahne.js';
import { DEFAULT_PALETTE, drawScene } from '../../../sablon/notr/sahne.js';

test('nötr sahne kanonik paleti kullanır ve yalnız zemini boyar', () => {
  assert.deepEqual(DEFAULT_PALETTE, canonical);
  const calls = [];
  const g = { fillRect(...args) { calls.push([this.fillStyle, ...args]); } };
  drawScene(g, { profile: { kare: { w: 1080, h: 1920 } }, palette: DEFAULT_PALETTE });
  assert.deepEqual(calls, [[canonical.zemin, 0, 0, 1080, 1920]]);
});
