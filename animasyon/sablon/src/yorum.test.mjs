import assert from 'node:assert/strict';
import { test } from 'node:test';
import { YORUM_SN, yorumKonumu, yorumMetni, yorumOpaklik } from './yorum.js';

const lines = [{ id: 'a', t0: 0, t1: 5 }, { id: 'release', t0: 51.8, t1: 56.9 }];

test('the card stays hidden until the last seconds of the final line', () => {
  assert.equal(yorumOpaklik(lines, 3), 0);
  assert.equal(yorumOpaklik(lines, 56.9 - YORUM_SN - 0.01), 0);
  assert.equal(yorumOpaklik(lines, 56.9 - YORUM_SN + 0.3), 1);
  assert.equal(yorumOpaklik(lines, 56.89), 1);
});

test('the card disappears with the last line, before the fade and credit', () => {
  assert.equal(yorumOpaklik(lines, 56.9), 0);
  assert.equal(yorumOpaklik(lines, 58), 0);
});

test('a short final line shows the card from its own start, never earlier', () => {
  const short = [{ id: 'release', t0: 10, t1: 11 }];
  assert.equal(yorumOpaklik(short, 9.9), 0);
  assert.ok(yorumOpaklik(short, 10.2) > 0);
});

test('the card sits above the caption panel and inside the text area', () => {
  const bounds = { x0: 60, x1: 940, y0: 250, y1: 1480 };
  const layout = { pillWidth: 600, pillHeight: 96 };
  const captionTop = 1200;
  for (const t of [0, 0.3, 0.6, 1.1]) {
    const box = yorumKonumu(layout, bounds, captionTop, t);
    assert.ok(box.bottom <= captionTop - 26 - 10, `bottom ${box.bottom}`);
    assert.ok(box.left >= bounds.x0 && box.right <= bounds.x1);
    assert.ok(box.top >= bounds.y0);
  }
});

test('copy follows the channel language, and a channel can override it', () => {
  assert.equal(yorumMetni('en'), 'Comment your answer');
  assert.equal(yorumMetni('tr'), 'Cevabını yorumlara yaz');
  assert.equal(yorumMetni('en', 'Tell us below'), 'Tell us below');
});
