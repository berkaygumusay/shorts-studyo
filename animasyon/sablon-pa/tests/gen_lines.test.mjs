import assert from 'node:assert/strict';
import test from 'node:test';
import { legacyPlacement, placement, timeline } from './fikstur.mjs';
import { scheduleFor } from '../tools/gen_lines.mjs';

test('s004 üzerinde Node ve TypeScript aynı yarım vuruşları ve okuma süresini hesaplar', () => {
  assert.equal(placement.yerlesim_hatasi, null);
  const schedule = scheduleFor(placement.narration, timeline, 30);
  for (const screen of placement.ekranlar) {
    const end = timeline.downbeats[screen.olcu_bas - 1 + screen.olcu_sayisi];
    for (const sentence of screen.cumleler) {
      assert.equal(sentence.sigiyor, true);
      const line = schedule.lines.find(line => line.id === sentence.id);
      assert.equal(line.t1 - line.t0, sentence.sure_sn);
      assert.equal(line.t1, line.role === 'cumle1'
        ? schedule.lines.find(next => next.card === line.card && next.role === 'cumle2').t0
        : end);
      assert.ok(!Object.hasOwn(line, 'read_t1'));
      assert.ok(line.wipe_t1 > line.t0);
    }
  }
  assert.deepEqual(schedule.fade, { t0: timeline.beats[60], t1: timeline.beats[61], tail_beats: 2 });
  assert.equal(schedule.dur, timeline.beats[63]);
  assert.equal(schedule.fps, 30);
  assert.ok(schedule.lines.some(({ text }) => [...text].length >= 88));
  const edited = structuredClone(placement.narration);
  edited.lines[1].beat -= 0.5;
  assert.throws(() => scheduleFor(edited, timeline, 30), /yerleşimi güncel değil/u);
});

test('eski s004 metnini aynen taşımak sözsüz segment kuralına takılır', () => {
  assert.match(legacyPlacement.yerlesim_hatasi, /segment/u);
  assert.throws(() => scheduleFor(legacyPlacement.narration, timeline, 30), /segment/u);
});

test('ikinci cümle yoksa ilk cümle ekran sınırına kadar kalır', () => {
  const narration = structuredClone(placement.narration);
  narration.lines = narration.lines.filter(line => line.card !== 1 || line.role === 'cumle1');
  const [first, next] = scheduleFor(narration, timeline, 30).lines;
  assert.equal(first.t1, next.t0);
  assert.equal(first.t1, timeline.downbeats[3]);
});
