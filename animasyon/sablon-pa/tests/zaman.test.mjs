import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { frameAt, beatTime, beatAt } from '../src/pa-zaman.js';

const timeline = JSON.parse(readFileSync(new URL('../../../kanallar/plak-arkasi/bolumler/s004-stairway-to-heaven/timeline.json', import.meta.url)));
test('frameAt s004 kayan temposunu ve ölçü sınırını korur', () => {
  const time = beatTime(timeline, 1, 4.5);
  assert.equal(time, (timeline.beats[3] + timeline.beats[4]) / 2);
  const schedule = { dur: 30, fade: { t0: 27, t1: 28 }, lines: [{ t0: 0, t1: 9 }, { t0: time, t1: 9 }] };
  assert.deepEqual(frameAt(schedule, timeline, time), { t: time, sceneIndex: 1, fade: 0, bar: 1, beat: 4.5 });
  assert.ok(Object.isFrozen(frameAt(schedule, timeline, time)));
  assert.deepEqual(beatAt(timeline, timeline.downbeats[1]), { bar: 2, beat: 1 });
});
