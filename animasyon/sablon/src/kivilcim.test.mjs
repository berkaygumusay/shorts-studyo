import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as marka from './marka.js';
import { frameAt } from './zaman.js';

const fade = { t0: 4, t1: 5 };

test('kıvılcım sönme tamamlanmadan görünmez ve fitilin ucunda başlar', () => {
  assert.equal(marka.kivilcimDurumu(4.9, fade).gorunur, false);
  const start = marka.kivilcimDurumu(5, fade);
  assert.equal(start.gorunur, true);
  assert.equal(start.ilerleme, 0);
});

test('yanma 0,6 sn sonra yarıdadır ve 1,2 sn sonra tamamlanır', () => {
  assert.ok(Math.abs(marka.kivilcimDurumu(5.6, fade).ilerleme - 0.5) < 1e-9);
  assert.equal(marka.kivilcimDurumu(6.2, fade).ilerleme, 1);
  assert.equal(marka.kivilcimDurumu(7, fade).ilerleme, 1);
});

test('titreşim deterministiktir ve ölçek 0,9–1,1 aralığındadır', () => {
  for (let frame = 0; frame <= 90; frame++) {
    const t = 4 + frame / 30;
    const state = marka.kivilcimDurumu(t, fade);
    assert.ok(state.olcek >= 0.9 && state.olcek <= 1.1);
    assert.deepEqual(marka.kivilcimDurumu(t, fade), state);
  }
  assert.notEqual(marka.kivilcimDurumu(6.2, fade).olcek, marka.kivilcimDurumu(6.23, fade).olcek);
});

const bounds = { x0: 60, x1: 940, y0: 250, y1: 1480 };
const channel = {
  profil: { dil: 'en', metin: bounds }, kapanis_kunyesi: 'Before It Drops', program_adi: 'Before the Premiere',
  marka_paleti: { zemin: '#2B0130', krem: '#FEF6D4', kivilcim: '#FE5001' },
};

test('künye kutuları güvenli alandadır ve fitil D’ye yaklaşık 12 px kala durur', () => {
  const schedule = { fade, dur: 7, lines: [{ t0: 0.1, t1: 4 }] };
  let fuse;
  let start;
  let end;
  const ctx = {
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, closePath() {},
    lineTo() {}, quadraticCurveTo() {}, roundRect() {}, fill() {}, fillText() {},
    moveTo(x, y) { start = [x, y]; },
    bezierCurveTo(...points) { fuse = points; },
    stroke() { end = fuse.slice(-2); },
    measureText(label) {
      const size = Number(this.font.match(/(\d+)px/)[1]);
      const halfWidth = label.length * size * 0.28;
      return { width: 2 * halfWidth, actualBoundingBoxLeft: halfWidth, actualBoundingBoxRight: halfWidth,
        actualBoundingBoxAscent: size * 0.4, actualBoundingBoxDescent: size * 0.3 };
    },
  };
  const credit = marka.layoutCredit(ctx, channel, fade);
  const otherCredit = marka.layoutCredit(ctx, { ...channel, marka_paleti: undefined }, fade);
  assert.equal(credit.endGround, '#2B0130');
  assert.equal(otherCredit.endGround, '#0b1019');
  function sample(time) {
    const boxes = marka.drawCredit(ctx, credit, frameAt(schedule, time), bounds, {}, null);
    assert.deepEqual(boxes.map(({ id }) => id), ['kunye-isaret', 'kunye', 'kunye-program']);
    for (const [i, { x0, y0, x1, y1, pass }] of boxes.entries()) {
      assert.ok(x0 >= bounds.x0 && x1 <= bounds.x1 && y0 >= bounds.y0 && y1 <= bounds.y1);
      assert.ok(!pass);
      if (i) assert.ok(boxes[i - 1].y1 <= y0);
    }
    return { end, distance: Math.hypot(end[0] - start[0], end[1] - start[1]) };
  }
  const stopped = sample(7);
  assert.ok(stopped.distance > 11 && stopped.distance < 13);
  assert.deepEqual(sample(6.2), stopped);
  assert.ok(sample(5.6).distance > stopped.distance);
  assert.ok(sample(5.01).distance > sample(5.6).distance);
});
