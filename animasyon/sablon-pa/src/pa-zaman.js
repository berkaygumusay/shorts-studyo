// Positions are continuous beat indices. Extend the final measured interval
// only when the logo tail runs past the available beat map.
export function timeAt(timeline, index) {
  const beats = timeline.beats;
  const last = beats.length - 1;
  const whole = Math.floor(index);
  if (index >= last) return beats[last] + (index - last) * (beats[last] - beats[last - 1]);
  if (index - whole === 0.5) return (beats[whole] + beats[whole + 1]) / 2;
  return beats[whole] + (index - whole) * (beats[whole + 1] - beats[whole]);
}

export const beatTime = (timeline, bar, beat) => timeAt(timeline, (bar - 1) * 4 + beat - 1);

export function beatIndexAt(timeline, time) {
  const beats = timeline.beats;
  let left = 0, right = beats.length - 1;
  while (right - left > 1) {
    const mid = Math.floor((left + right) / 2);
    if (beats[mid] <= time) left = mid;
    else right = mid;
  }
  return left + Math.max(0, time - beats[left]) / (beats[right] - beats[left]);
}

export function beatAt(timeline, time) {
  const index = beatIndexAt(timeline, time);
  return { bar: Math.floor(index / 4) + 1, beat: 1 + index % 4 };
}

export function frameAt(schedule, timeline, time) {
  const t = Math.max(0, Math.min(schedule.dur, time));
  const next = schedule.lines.findIndex(line => line.t0 > t);
  const sceneIndex = next < 0 ? schedule.lines.length - 1 : Math.max(0, next - 1);
  const fade = Math.max(0, Math.min(1, (t - schedule.fade.t0) / (schedule.fade.t1 - schedule.fade.t0)));
  return Object.freeze({ t, sceneIndex, fade, ...beatAt(timeline, t) });
}
