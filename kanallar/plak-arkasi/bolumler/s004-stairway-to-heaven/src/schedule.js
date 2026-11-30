// schedule.js · when each sentence is on screen. Pure ESM: the page (film.js) and tools/gen_lines.mjs both import it, so the
// picture and the checks always agree. All positions are in BEATS of timeline.json (TL.pos / TL.at), never seconds in the data.
//
// Two modes:
//  - reading (no audio/voice/dur.json): the bar/beat/bars_hold written in script/narration.json (G13 reading schedule).
//  - voice (audio/voice/dur.json present, G15): the first sentence starts where narration.json puts it; its clip is placed so the
//    FIRST WORD (words.json[id][0].start = lead) lands on the sentence's beat; every sentence holds max(clip end + 0.3 s, G13
//    reading time after it has printed), and the next one starts on the next point of the film's beat grid after that.
//    GRID = 0.5: the half-beat grid every sentence and event of this film already sits on (beatcheck --sub 2). With GRID = 1
//    (whole beats only) the film needs 23 bars instead of 22 (measured with the real voices, 2026-11-17).
//    The closing fade starts where the closing sentence ends and lasts ≥ FADE_BEATS; then an empty dark ground of 0.8–1.2 s.
//    If that no longer fits timeline.json's dur, `need` reports how many bars the film needs (songsync is not re-run here).
// Every picture event in film.js is written relative to the NOMINAL start of its sentence (narration.json), so it moves
// with the sentence when the voice schedule shifts it (shift(id) = actual start − nominal start, in beats).
export const PRINT = 0.25;                       // beats: the band of light that prints a sentence
export const VOICE_PAD = 0.3;                    // s after the voice ends (G15)
export const FADE_BEATS = 2;                     // the closing fade, in beats
export const EMPTY_MIN = 0.8;
export const GRID = 0.5;                         // beats: where a sentence may start (see above)                    // s of empty dark ground at the end (G5)
export const need = (text) => text.replace(/\s/g, '').length / 15 + 1.5;   // the readcheck rule (single source)

export function makeSchedule(TL, N, dur = null, lead = {}) {
  const lines = [...N.lines].sort((a, b) => TL.posAt(a.bar, a.beat) - TL.posAt(b.bar, b.beat));
  const nom = lines.map(n => ({ id: n.id, p0: TL.posAt(n.bar, n.beat), p1: TL.posAt(n.bar, n.beat + n.bars_hold * 4) }));
  const nomFade = N.fade ? [TL.posAt(...N.fade.from), TL.posAt(...N.fade.to)] : null;
  const mode = dur ? 'voice' : 'reading';
  let out;
  if (!dur) out = nom.map(x => ({ ...x }));
  else {
    const miss = lines.filter(n => !(dur[n.id] > 0)).map(n => n.id);
    if (miss.length) throw new Error('audio/voice/dur.json: no duration for ' + miss.join(', '));
    out = []; let p = nom[0].p0;
    for (const n of lines) {
      const t0 = TL.at(1, 1 + p), land = TL.at(1, 1 + p + PRINT);
      const ld = lead[n.id] || 0, endT = Math.max(t0 - ld + dur[n.id] + VOICE_PAD, land + need(n.text));
      const p1 = Math.ceil(TL.pos(endT) / GRID - 1e-6) * GRID;   // the next grid point at or after the hold
      out.push({ id: n.id, p0: p, p1, voice: dur[n.id], lead: ld }); p = p1;
    }
  }
  const last = out[out.length - 1];
  let fade, end = TL.dur, needBars = null, spare = 0;
  if (mode === 'reading') fade = nomFade;
  else {
    // the fade runs from the closing sentence's end to the last half beat that leaves ≥ EMPTY_MIN s of empty ground (≥ FADE_BEATS)
    fade = [last.p1, Math.max(last.p1 + FADE_BEATS, Math.floor(2 * TL.pos(end - EMPTY_MIN) + 1e-6) / 2)];
    if (fade[1] - fade[0] > 4) spare = Math.floor((fade[1] - fade[0] - FADE_BEATS) / 4);   // whole bars the film could lose
    const fadeEnd = TL.at(1, 1 + fade[1]);
    if (end - fadeEnd < EMPTY_MIN - 1e-6) {               // does not fit: how many bars of the beat map would it need?
      let b = Math.round(TL.pos(TL.dur) / 4); while (TL.at(b + 1, 1) - fadeEnd < EMPTY_MIN - 1e-6) b++;
      needBars = b;
    }
  }
  const S = Object.fromEntries(out.map(x => [x.id, x])), NOM = Object.fromEntries(nom.map(x => [x.id, x]));
  return {
    mode, lines: out, byId: S, nominal: NOM, fade, nomFade, needBars, spare, dur: end,
    shift: (id) => S[id].p0 - NOM[id].p0,                 // beats
    t: (p) => TL.at(1, 1 + p),
  };
}
