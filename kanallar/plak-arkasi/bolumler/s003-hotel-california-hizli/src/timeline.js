// timeline.js · the only clock. Pure ESM (the page and tools/gen_lines.mjs both import it).
// Reads beats[] / downbeats[] (never bpm): replace timeline.json with a real, drifting beat map and everything re-times.
export function makeTL(j) {
  const B = j.beats, D = j.downbeats;
  if (!Array.isArray(B) || B.length < 2 || !Array.isArray(D) || D.length < 2) throw new Error('timeline.json needs beats[] and downbeats[]');
  // index (in beats) of each bar's first beat
  const bi = D.map(d => { let k = 0, best = 1e9; for (let i = 0; i < B.length; i++) { const e = Math.abs(B[i] - d); if (e < best) { best = e; k = i; } } return k; });
  const n = B.length - 1;
  const posToT = (p) => {
    if (p <= 0) return B[0] + p * (B[1] - B[0]);
    if (p >= n) return B[n] + (p - n) * (B[n] - B[n - 1]);
    const i = Math.floor(p); return B[i] + (B[i + 1] - B[i]) * (p - i);
  };
  // at(bar, beat): bar 1-based, beat 1-based and may be fractional (1.5 = the "and" of one). Bar bars+1 = the end.
  const at = (bar, beat = 1) => {
    const b0 = bar - 1 < bi.length ? bi[bar - 1] : bi[bi.length - 1] + (bar - bi.length) * 4;
    return posToT(b0 + (beat - 1));
  };
  // continuous beat position of a time (inverse of posToT)
  const pos = (t) => {
    if (t <= B[0]) return (t - B[0]) / (B[1] - B[0]);
    if (t >= B[n]) return n + (t - B[n]) / (B[n] - B[n - 1]);
    let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (B[m] <= t) lo = m; else hi = m; }
    return lo + (t - B[lo]) / (B[lo + 1] - B[lo]);
  };
  const posAt = (bar, beat = 1) => (bar - 1 < bi.length ? bi[bar - 1] : bi[bi.length - 1] + (bar - bi.length) * 4) + (beat - 1);
  return { at, pos, posAt, dur: j.dur ?? B[n], bars: D.length - 1, beats: B };
}
// filmEnd (2026-11-18, kullanıcı: logo daha uzun kalsın): the film runs on narration.json fade.tail_beats whole beats past
// timeline.json dur (the end of its last bar), so the end logo holds ~2 s. Only the film's length uses it (window.DUR, render clamp,
// lines.json dur → the voice track's silence padding); the fade and everything before it stay keyed to TL.dur.
// Hızlı sürüm pilotu (2026-11-21): with fade.logo_beats the film ends that many beats after fade.to (the logo's own length: ½ beat in +
// 2.5 beats fully visible = 3, as before), because the fade now follows the voice and no longer ends on 18.4. Without it: as before.
export const filmEnd = (TL, fade) => fade && fade.logo_beats ? TL.at(1, 1 + TL.posAt(...fade.to) + fade.logo_beats)
  : TL.at(1, 1 + TL.pos(TL.dur) + ((fade && fade.tail_beats) || 0));
