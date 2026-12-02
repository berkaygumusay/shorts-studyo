// script/narration.json + script/texts.json + timeline.json → script/lines.json (every on-screen text, its time, its fact ids).
// Usage: node tools/gen_lines.mjs   (run from anywhere; paths are relative to the episode folder)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { makeTL, filmEnd } from '../src/timeline.js';
import { LOGO } from '../src/endlogo.js';   // the logo's fade-in length (beats), for the end report only
const EP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const J = f => JSON.parse(fs.readFileSync(path.join(EP, f), 'utf8'));
const TLFILE = process.argv[2] || 'timeline.json';     // optional: another beat map (re-timing tests)
const TL = makeTL(J(TLFILE)), N = J('script/narration.json'), X = J('script/texts.json');
// Hızlı sürüm pilotu (2026-11-21, G15 + user decision): the schedule in narration.json was written from the voice by tools/fill_timing.py
// (first word on the sentence's beat, hold = clip + VOICE_PAD rounded up to the next half beat). The voice data are read here to check it.
const VDUR = J('audio/voice/dur.json'), VW = J('audio/voice/words.json'), VOICE_PAD = 0.3;
const LEAD = Object.fromEntries(Object.entries(VW).map(([k, w]) => [k, w[0].start]));
// the series künye (place, size, inset, gap) has one source for every episode: brand/kimlik/seri.json. Since 2026-11-17 it sits inside the
// narration block at its bottom edge (place 'block-bottom'); the old top-band fields (y, band) are refused so no code path reads stale values.
// The render server only serves the episode folder, so it is copied here as script/series.json (generated, do not edit).
{ const src = path.resolve(EP, '../../marka/kimlik/seri.json'); const j = JSON.parse(fs.readFileSync(src, 'utf8')); const h = j.header || {}; if (h.place !== 'block-bottom' || !(h.size > 0) || !(h.inset > 0) || !(h.gap > 0) || !Array.isArray(h.block) || h.block.length !== 4 || 'y' in h || 'band' in h) throw new Error('brand/kimlik/seri.json: header must be {place: "block-bottom", block, size, inset, gap} (no y / band)'); fs.writeFileSync(path.join(EP, 'script/series.json'), JSON.stringify({ _: 'ÜRETİLDİ: brand/kimlik/seri.json kopyası (tools/gen_lines.mjs). Elle düzenleme.', ...j }, null, 1)); }
const r = x => +x.toFixed(6);
const lines = [];
for (const t of X.texts) {
  const o = { id: t.id, kind: t.kind, text: t.text, t0: t.from ? r(TL.at(...t.from)) : -1, t1: r(TL.at(...t.to)), facts: t.facts || [] };
  if (t.pass || t.factpass) o.pass = true;
  lines.push(o);
}
for (const n of N.lines) {
  const t0 = TL.at(n.bar, n.beat), t1 = TL.at(n.bar, n.beat + n.bars_hold * 4);
  lines.push({ id: n.id, kind: 'narration', text: n.text, t0: r(t0), t1: r(t1), facts: n.facts, card: n.card, at: `${n.bar}.${n.beat}`,
    voice: VDUR[n.id], voice_at: r(t0 - LEAD[n.id]), lead: r(LEAD[n.id]),
    rows: n.rows.map(q => ({ text: q.text, t0: r(TL.at(q.bar, q.beat)) })) });
}
// the fade at the end (narration.json "fade"): the picture goes down to the dark ink, then an empty dark ground to the end (a logo will go there)
const FADE = N.fade ? { t0: r(TL.at(...N.fade.from)), t1: r(TL.at(...N.fade.to)) } : null;   // from = the end of s6a (fill_timing.py)
lines.sort((a, b) => a.t0 - b.t0);
const words = N.lines.reduce((s, n) => s + n.text.split(/\s+/).length, 0);
// 2026-11-18: the film's length = timeline.json dur + narration.json fade.tail_beats (the end logo holds ~2 s; src/timeline.js filmEnd).
// Hızlı sürüm pilotu: fade.to + fade.logo_beats instead (the same logo length; filmEnd).
// lines.json dur is what the voice track is padded to (tools/voice_track.py, the AAC/mux -t); the fade above stays keyed to TL.dur.
const FILM_END = filmEnd(TL, N.fade);
fs.writeFileSync(path.join(EP, 'script/lines.json'), JSON.stringify({ _: 'ÜRETİLDİ: tools/gen_lines.mjs (narration.json + texts.json + timeline.json). Elle düzenleme.', dur: FILM_END, ...(FADE ? { fade: FADE } : {}), lines }, null, 1));
console.log(`lines.json: ${lines.length} satır · anlatım ${N.lines.length} cümle, ${words} kelime, ${(words / TL.dur).toFixed(2)} kelime/sn`);
// v8 (G13): ONE sentence at a time in the block (slot "s1"); its rows print together, behind one half-beat squeegee pull across the block.
// Hızlı sürüm pilotu (2026-11-21, user decision): the voice carries the text. For voiced sentences the G13 reading time (nonspace/15 + 1.5 s
// after landing) is REPORTED (column G13), not required: SHORT and LONGHOLD (both G13) are replaced by the voice rules below, which are the
// schedule's own definition. Changed check, for the main session's review (NOTES.md). Checks (exit 1):
//  VOICE     a sentence stays on screen until its clip has ended + VOICE_PAD (tools/voice_track.py checks the same in the track)
//  TIGHT     …and not longer: it ends on the first half beat at or after that (+ its declared hold_extra_beats, with a reason in _hold)
//  OVERLAP   the clips never overlap (each clip starts after the previous one has ended)
//  END       a sentence ends where the next one starts (no empty block between sentences); the last one ends where the fade starts
//  SLOT/ROLE schema; ROWS the rows spell the sentence, ≤ 3 rows (guide §4: ≤ 3 rows, s004), printed together; LONG > 16 words
//  TEXT      id / text / facts / card / part = the approved text (script/v8_hizli/narration.approved.json), character for character
const PRINT = 0.5;                                                  // beats: the squeegee pull that prints a sentence
const MAX_ROWS = 3;
const need = (s) => s.replace(/\s/g, '').length / 15 + 1.5;
const t0Of = n => TL.at(n.bar, n.beat), endOf = n => TL.at(n.bar, n.beat + n.bars_hold * 4), landOf = n => TL.at(n.bar, n.beat + PRINT);
const snapUp = (t) => TL.at(1, 1 + Math.ceil(2 * TL.pos(t) - 1e-6) / 2);   // next half beat at or after t
let bad = 0; const fail = (m) => { bad++; console.log(m); };
{ const A = J('script/v8_hizli/narration.approved.json').lines, key = n => JSON.stringify([n.id, n.text, n.facts, n.card, n.part]);
  const diff = A.length !== N.lines.length ? ['count'] : A.filter((a, i) => key(a) !== key(N.lines[i])).map(a => a.id);
  if (diff.length) fail('TEXT narration.json differs from script/v8_hizli/narration.approved.json: ' + diff.join(', '));
  else console.log(`metin: onaylı kopyayla birebir aynı (${A.length} cümle, script/v8_hizli/narration.approved.json)`); }
const seq = [...N.lines].sort((a, b) => t0Of(a) - t0Of(b));
console.log('cümle tablosu (başlangıç → bitiş · ses · ilk kelime → son kelime · boşluk → sonraki · G13 gereken / ekranda):');
let sumNeed = 0, sumSpeech = 0, g13short = 0; const gaps = [];
seq.forEach((n, i) => {
  if (n.slot !== 's1') fail(`SLOT ${n.id}: v8 has one slot, "s1"`);
  if (!['cumle1', 'cumle2', 'kapanis'].includes(n.role)) fail(`ROLE ${n.id}: role must be cumle1 | cumle2 | kapanis`);
  if (n.rows.map(q => q.text).join(' ') !== n.text) fail(`ROWS ${n.id}: the rows do not spell the sentence`);
  if (n.rows.length > MAX_ROWS) fail(`ROWS ${n.id}: more than ${MAX_ROWS} rows`);
  if (n.rows.some(q => Math.abs(TL.at(q.bar, q.beat) - t0Of(n)) > 1e-6)) fail(`ROWS ${n.id}: the rows print together (same bar/beat as the sentence)`);
  if (n.text.split(/\s+/).length > 16) fail(`LONG ${n.id}: > 16 kelime`);
  const end = i + 1 < seq.length ? t0Of(seq[i + 1]) : (FADE ? FADE.t0 : TL.dur);
  if (Math.abs(endOf(n) - end) > 1e-6) fail(`END ${n.id}: ends at ${endOf(n).toFixed(3)}, must end at ${end.toFixed(3)} (${i + 1 < seq.length ? 'the next sentence' : 'the fade'})`);
  if (!(VDUR[n.id] > 0) || !VW[n.id]) { fail(`VOICE ${n.id}: no clip in audio/voice (dur.json / words.json)`); return; }
  const clip0 = t0Of(n) - LEAD[n.id], clip1 = clip0 + VDUR[n.id], w0 = t0Of(n), w1 = clip0 + VW[n.id].at(-1).end;
  if (endOf(n) < clip1 + VOICE_PAD - 1e-6) fail(`VOICE ${n.id}: on screen until ${endOf(n).toFixed(3)}, the clip ends at ${clip1.toFixed(3)} (+${VOICE_PAD} s)`);
  const tight = TL.at(1, 1 + TL.pos(snapUp(clip1 + VOICE_PAD)) + (n.hold_extra_beats || 0));
  if (n.hold_extra_beats && !n._hold) fail(`TIGHT ${n.id}: hold_extra_beats without a reason (_hold)`);
  if (endOf(n) > tight + 1e-6) fail(`TIGHT ${n.id}: on screen until ${endOf(n).toFixed(3)} > the first half beat after the clip + pad (${tight.toFixed(3)})`);
  if (i > 0) { const p = seq[i - 1], pc1 = t0Of(p) - LEAD[p.id] + VDUR[p.id]; if (clip0 < pc1 - 1e-6) fail(`OVERLAP ${n.id}: its clip starts at ${clip0.toFixed(3)}, ${p.id}'s ends at ${pc1.toFixed(3)}`); }
  const nx = seq[i + 1], gap = nx ? t0Of(nx) - w1 : null; if (gap != null) gaps.push(gap);
  const got = endOf(n) - landOf(n), nd = need(n.text); sumNeed += nd; sumSpeech += w1 - w0; if (got < nd - 1e-6) g13short++;
  console.log(`  ${n.id}: ${n.bar}.${n.beat} · ${t0Of(n).toFixed(2)} → ${endOf(n).toFixed(2)} sn · ses ${VDUR[n.id].toFixed(2)} · konuşma ${w0.toFixed(2)} → ${w1.toFixed(2)} · boşluk ${gap == null ? '—' : gap.toFixed(2)}${n.hold_extra_beats ? ` (+${n.hold_extra_beats} vuruş: ${n._hold.slice(0, 40)}…)` : ''} · G13 ${nd.toFixed(2)} / ${got.toFixed(2)}${got < nd - 1e-6 ? ' (kısa; pilot kuralı)' : ''}`);
});
gaps.sort((a, b) => a - b);
console.log(`  boşluk (son kelime → sonraki ilk kelime): en az ${gaps[0].toFixed(2)} · ortanca ${gaps[gaps.length >> 1].toFixed(2)} · en çok ${gaps.at(-1).toFixed(2)} sn · G13 okuma süresinden kısa kalan ${g13short}/${seq.length} cümle (pilot: ses taşır)`);
console.log(`  konuşma payı: ${sumSpeech.toFixed(1)} sn / film ${FILM_END.toFixed(2)} sn = %${(100 * sumSpeech / FILM_END).toFixed(1)}`);
console.log(`  okuma gereği toplamı ${sumNeed.toFixed(1)} sn · ilk cümle ${t0Of(seq[0]).toFixed(2)} → son cümle sonu ${endOf(seq[seq.length - 1]).toFixed(2)} sn`);
if (FADE) console.log(`  sönme ${FADE.t0.toFixed(3)} → ${FADE.t1.toFixed(3)} sn (${(FADE.t1 - FADE.t0).toFixed(2)} sn) · logo ${FADE.t1.toFixed(3)} → tam ${TL.at(1, 1 + TL.pos(FADE.t1) + LOGO.inBeats).toFixed(3)} → son ${FILM_END.toFixed(3)} sn (tam görünür ${(FILM_END - TL.at(1, 1 + TL.pos(FADE.t1) + LOGO.inBeats)).toFixed(2)} sn; ${N.fade.logo_beats ? `fade.to + ${N.fade.logo_beats} vuruş` : `ölçü sonu ${TL.dur.toFixed(3)} + ${N.fade.tail_beats || 0} vuruş`})`);
process.exit(bad ? 1 : 0);
