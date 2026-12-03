import assert from 'node:assert/strict';
import { test } from 'node:test';
import { okunurPanel } from './kontrast.js';
import { frameAt } from './zaman.js';

const rgb = hex => hex.match(/[\da-f]{2}/gi).map(byte => parseInt(byte, 16));
const luminance = color => color.reduce((sum, byte, i) => {
  const c = byte / 255;
  return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
}, 0);

test('panel her sahne zemini üzerinde en az 7:1 kontrast sağlar', () => {
  for (const requested of ['#f5ecdd', '#ffffff', '#bbbbbb', '#a1a1a1', '#888888', '#000000', '#008800']) {
    const { ink, fill } = okunurPanel(requested, 0xe8);
    const [r, g, b, a] = rgb(fill);
    const fg = luminance(rgb(ink));
    for (let pixel = 0; pixel <= 255; pixel++) {
      const bg = luminance([r, g, b].map(c => Math.round((c * a + pixel * (255 - a)) / 255)));
      assert.ok((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) >= 7, `${requested} / ${pixel}`);
    }
  }
  assert.deepEqual(okunurPanel('#f5ecdd', 0xe8), { ink: '#f5ecdd', fill: '#0b1019e8' });
});

test('künye görünürken sönme zemini opaktır', () => {
  const schedule = { dur: 5, fade: { t0: 2, t1: 3 }, lines: [{ t0: 0, t1: 2 }] };
  for (let f = 0; f <= 300; f++) {
    const { creditOpacity, fade } = frameAt(schedule, f / 60);
    if (creditOpacity > 0) assert.equal(fade, 1);
  }
});
