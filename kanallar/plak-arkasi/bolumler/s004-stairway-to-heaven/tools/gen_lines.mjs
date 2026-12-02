// script/narration.json + script/texts.json + timeline.json → script/lines.json (every on-screen text, its time, its fact ids).
// Usage: node tools/gen_lines.mjs   (run from anywhere; paths are relative to the episode folder)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { makeTL, filmEnd } from '../src/timeline.js';
import { LOGO } from '../src/endlogo.js';   // the logo's fade-in length (beats), for the end report only
import { makeSchedule, need, PRINT, VOICE_PAD } from '../src/schedule.js';
const EP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const J = f => JSON.parse(fs.readFileSync(path.join(EP, f), 'utf8'));
const TLFILE = process.argv[2] || 'timeline.json';     // optional: another beat map (re-timing tests)
const TL = makeTL(J(TLFILE)), N = J('script/narration.json'), X = J('script/texts.json');
// G15: with audio/voice/dur.json (the voice clips, written by tools/tts_cartesia.py) the schedule follows the voice; without it, the
// G13 reading schedule of narration.json. One schedule module (src/schedule.js) for the page and this tool.
const DURF = process.env.VOICE_DUR || path.join(EP, 'audio/voice/dur.json');   // VOICE_DUR=<file>: a test schedule
const VDUR = fs.existsSync(DURF) ? JSON.parse(fs.readFileSync(DURF, 'utf8')) : null;
const WF = path.join(path.dirname(DURF), 'words.json');
const LEAD = VDUR && fs.existsSync(WF) ? Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(WF, 'utf8'))).map(([k, w]) => [k, w[0].start])) : {};
const SCH = makeSchedule(TL, N, VDUR, LEAD);
const bb = (p) => { const b = Math.floor(p / 4) + 1, q = p - (b - 1) * 4 + 1; return `${b}.${+q.toFixed(2)}`; };   // beat position → bar.beat
console.log(`zamanlama: ${SCH.mode === 'voice' ? 'SES (audio/voice/dur.json, G15)' : 'okuma (narration.json, G13; ses dosyası yok)'}`);
{ const A = J('script/v0/narration.approved.json'); // TEXT: the approved text, character for character (ids, facts, parts, cards too)
  const bad = A.lines.length !== N.lines.length ? ['count'] : A.lines.filter((a, i) => { const b = N.lines[i]; return a.id !== b.id || a.text !== b.text || JSON.stringify(a.facts) !== JSON.stringify(b.facts) || a.part !== b.part || a.card !== b.card; }).map(a => a.id);
  if (bad.length) { console.log('TEXT narration.json differs from script/v0/narration.approved.json:', bad.join(', ')); process.exit(1); }
  console.log('metin: onaylı kopyayla birebir aynı (' + A.lines.length + ' cümle)'); }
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
  const x = SCH.byId[n.id], t0 = SCH.t(x.p0), t1 = SCH.t(x.p1);
  lines.push({ id: n.id, kind: 'narration', text: n.text, t0: r(t0), t1: r(t1), facts: n.facts, card: n.card, at: bb(x.p0), until: bb(x.p1),
    ...(x.voice ? { voice: x.voice, voice_at: r(t0 - x.lead), lead: r(x.lead) } : {}), rows: n.rows.map(q => ({ text: q.text, t0: r(t0) })) });
}
// the fade at the end (narration.json "fade"): the picture goes down to the dark ink, then an empty dark ground to the end (a logo will go there)
const FADE = SCH.fade ? { t0: r(SCH.t(SCH.fade[0])), t1: r(SCH.t(SCH.fade[1])), at: bb(SCH.fade[0]), until: bb(SCH.fade[1]) } : null;
lines.sort((a, b) => a.t0 - b.t0);
const words = N.lines.reduce((s, n) => s + n.text.split(/\s+/).length, 0);
// 2026-11-18: the film's length = timeline.json dur + narration.json fade.tail_beats (the end logo holds ~2 s; src/timeline.js filmEnd).
// lines.json dur is what the voice track is padded to (tools/voice_track.py, the AAC/mux -t); the fade above stays keyed to TL.dur.
const FILM_END = filmEnd(TL, N.fade);
fs.writeFileSync(path.join(EP, 'script/lines.json'), JSON.stringify({ _: 'ÜRETİLDİ: tools/gen_lines.mjs (narration.json + texts.json + timeline.json [+ audio/voice/dur.json]). Elle düzenleme.', mode: SCH.mode, dur: FILM_END, ...(FADE ? { fade: FADE } : {}), lines }, null, 1));
console.log(`lines.json: ${lines.length} satır · anlatım ${N.lines.length} cümle, ${words} kelime, ${(words / TL.dur).toFixed(2)} kelime/sn`);
// ONE sentence at a time in the block (slot "s1"); its rows print together in a quarter beat from its (bar, beat).
// Reading time = nonspace/15 + 1.5 s after the sentence has fully printed (the readcheck rule: the single source).
// Checks (exit 1):
//  SHORT     a sentence must stay ≥ need after it has landed
//  LONGHOLD  …and not longer than 1.3 × need (rounded up to the next half beat)
//  END       a sentence ends where the next one starts (no empty block between sentences); the last one ends where the fade starts
//  SLOT/ROLE schema; ROWS the rows spell the sentence, ≤ MAX_ROWS rows, printed together; LONG > 16 words
// MAX_ROWS = 3 (s004, user decision 2026-11-17: IM Fell English 54 px, up to 3 centred rows; the guide now allows ≤ 3 rows).
// The approved sentences are 76–85 letters; none fits two rows of ≥ 54 px within 800 px. See NOTES.md v2.
const MAX_ROWS = 3;
const t0Of = n => SCH.t(SCH.byId[n.id].p0), endOf = n => SCH.t(SCH.byId[n.id].p1), landOf = n => SCH.t(SCH.byId[n.id].p0 + PRINT);
const snapUp = (t) => TL.at(1, 1 + Math.ceil(2 * TL.pos(t) - 1e-6) / 2);   // next half beat at or after t
let bad = 0; const fail = (m) => { bad++; console.log(m); };
const seq = [...N.lines].sort((a, b) => t0Of(a) - t0Of(b));
if (SCH.needBars) fail(`FIT the voice schedule needs ${SCH.needBars} bars (timeline.json has ${Math.round(TL.pos(TL.dur) / 4)}): the closing fade ends at ${SCH.t(SCH.fade[1]).toFixed(2)} s and needs ≥ 0.8 s of empty ground after it. Re-run songsync with --bars ${SCH.needBars} (main session).`);
if (SCH.spare) console.log(`  not: kapanış sönmesi ${SCH.fade[1] - SCH.fade[0]} vuruş; film ${SCH.spare} ölçü kısalabilir (timeline.json, ana oturum)`);
console.log('cümle tablosu (başlangıç → bitiş · basılma · okuma gereği · ekranda · oran):');
let sumNeed = 0;
seq.forEach((n, i) => {
  if (n.slot !== 's1') fail(`SLOT ${n.id}: one slot, "s1"`);
  if (!['cumle1', 'cumle2', 'kapanis'].includes(n.role)) fail(`ROLE ${n.id}: role must be cumle1 | cumle2 | kapanis`);
  if (n.rows.map(q => q.text).join(' ') !== n.text) fail(`ROWS ${n.id}: the rows do not spell the sentence`);
  if (n.rows.length > MAX_ROWS) fail(`ROWS ${n.id}: more than ${MAX_ROWS} rows`);
  if (n.rows.some(q => Math.abs(TL.at(q.bar, q.beat) - TL.at(n.bar, n.beat)) > 1e-6)) fail(`ROWS ${n.id}: the rows print together (same bar/beat as the sentence)`);
  if (n.text.split(/\s+/).length > 16) fail(`LONG ${n.id}: > 16 kelime`);
  const end = i + 1 < seq.length ? t0Of(seq[i + 1]) : (FADE ? FADE.t0 : TL.dur);
  if (Math.abs(endOf(n) - end) > 1e-6) fail(`END ${n.id}: ends at ${endOf(n).toFixed(3)}, must end at ${end.toFixed(3)} (${i + 1 < seq.length ? 'the next sentence' : 'the fade'})`);
  const got = endOf(n) - landOf(n), nd = need(n.text); sumNeed += nd;
  if (got < nd - 1e-6) fail(`SHORT ${n.id} need ${nd.toFixed(2)} got ${got.toFixed(2)}`);
  const vd = SCH.byId[n.id].voice;
  const ld = SCH.byId[n.id].lead || 0;
  if (vd && endOf(n) < t0Of(n) - ld + vd + VOICE_PAD - 1e-6) fail(`VOICE ${n.id}: on screen until ${endOf(n).toFixed(2)}, the voice ends at ${(t0Of(n) + vd).toFixed(2)} (+${VOICE_PAD} s)`);
  const maxEnd = Math.max(snapUp(landOf(n) + 1.3 * nd), vd ? TL.at(1, 1 + Math.ceil(2 * TL.pos(t0Of(n) - ld + vd + VOICE_PAD) - 1e-6) / 2) : 0);
  if (endOf(n) > maxEnd + 1e-6) fail(`LONGHOLD ${n.id} on screen ${got.toFixed(2)} s > 1.3 × ${nd.toFixed(2)} (rounded to the half beat)${vd ? ' and > voice + pad' : ''}`);
  console.log(`  ${n.id}: ${bb(SCH.byId[n.id].p0)} → ${bb(SCH.byId[n.id].p1)} · ${t0Of(n).toFixed(2)} → ${endOf(n).toFixed(2)} sn${vd ? ` · ses ${vd.toFixed(2)}` : ''} · basıldı ${landOf(n).toFixed(2)} · gereken ${nd.toFixed(2)} · ekranda ${got.toFixed(2)} · ×${(got / nd).toFixed(2)}`);
});
console.log(`  okuma gereği toplamı ${sumNeed.toFixed(1)} sn · ilk cümle ${t0Of(seq[0]).toFixed(2)} → son cümle sonu ${endOf(seq[seq.length - 1]).toFixed(2)} sn`);
if (FADE) console.log(`  sönme ${FADE.t0.toFixed(3)} → ${FADE.t1.toFixed(3)} sn (${(FADE.t1 - FADE.t0).toFixed(2)} sn) · logo ${FADE.t1.toFixed(3)} → tam ${TL.at(1, 1 + TL.pos(FADE.t1) + LOGO.inBeats).toFixed(3)} → son ${FILM_END.toFixed(3)} sn (tam görünür ${(FILM_END - TL.at(1, 1 + TL.pos(FADE.t1) + LOGO.inBeats)).toFixed(2)} sn; ölçü sonu ${TL.dur.toFixed(3)} + ${N.fade.tail_beats || 0} vuruş)`);
process.exit(bad ? 1 : 0);
