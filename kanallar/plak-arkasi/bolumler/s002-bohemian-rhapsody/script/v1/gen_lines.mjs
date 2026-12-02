// script/narration.json + script/texts.json + timeline.json → script/lines.json (every on-screen text, its time, its fact ids).
// Usage: node tools/gen_lines.mjs   (run from anywhere; paths are relative to the episode folder)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { makeTL } from '../src/timeline.js';
const EP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const J = f => JSON.parse(fs.readFileSync(path.join(EP, f), 'utf8'));
const TLFILE = process.argv[2] || 'timeline.json';     // optional: another beat map (re-timing tests)
const TL = makeTL(J(TLFILE)), N = J('script/narration.json'), X = J('script/texts.json');
// the series header (position, size, band) has one source for every episode and intro page: brand/kimlik/seri.json.
// The render server only serves the episode folder, so it is copied here as script/series.json (generated, do not edit).
{ const src = path.resolve(EP, '../../brand/kimlik/seri.json'); const j = JSON.parse(fs.readFileSync(src, 'utf8')); if (!j.header || !(j.header.size > 0)) throw new Error('brand/kimlik/seri.json: header.size missing'); fs.writeFileSync(path.join(EP, 'script/series.json'), JSON.stringify({ _: 'ÜRETİLDİ: brand/kimlik/seri.json kopyası (tools/gen_lines.mjs). Elle düzenleme.', ...j }, null, 1)); }
const r = x => +x.toFixed(6);
const lines = [];
for (const t of X.texts) {
  const o = { id: t.id, kind: t.kind, text: t.text, t0: t.from ? r(TL.at(...t.from)) : -1, t1: r(TL.at(...t.to)), facts: t.facts || [] };
  if (t.pass || t.factpass) o.pass = true;
  lines.push(o);
}
for (const n of N.lines) {
  const t0 = TL.at(n.bar, n.beat), t1 = TL.at(n.bar, n.beat + n.bars_hold * 4);
  lines.push({ id: n.id, kind: 'narration', text: n.text, t0: r(t0), t1: r(t1), facts: n.facts, card: n.card,
    rows: n.rows.map(q => ({ text: q.text, t0: r(TL.at(q.bar, q.beat)) })) });
}
// the fade at the end (narration.json "fade"): the picture goes down to the dark ink, then an empty dark ground to the end (a logo will go there)
const FADE = N.fade ? { t0: r(TL.at(...N.fade.from)), t1: r(TL.at(...N.fade.to)) } : null;
lines.sort((a, b) => a.t0 - b.t0);
const words = N.lines.reduce((s, n) => s + n.text.split(/\s+/).length, 0);
fs.writeFileSync(path.join(EP, 'script/lines.json'), JSON.stringify({ _: 'ÜRETİLDİ: tools/gen_lines.mjs (narration.json + texts.json + timeline.json). Elle düzenleme.', dur: TL.dur, ...(FADE ? { fade: FADE } : {}), lines }, null, 1));
console.log(`lines.json: ${lines.length} satır · anlatım ${N.lines.length} cümle, ${words} kelime, ${(words / TL.dur).toFixed(2)} kelime/sn`);
// v7: every screen holds two whole sentences (slot s1 = the block's upper half, s2 = its lower half; role cumle1 | cumle2 | kapanis).
// Both stay to the screen's end. Checks (exit 1):
//  SHORT  a row must stay ≥ max(chars/12 + 1, nonspace/15 + 1.5) s after it has landed (half a beat after its t0) — the readcheck rule
//  LONG   a sentence > 16 words (v7 rule for this episode; was 12)
//  ROWS   the rows must spell the sentence exactly; ≤ 2 rows per sentence
//  EARLY  sentence 2 may only start once every row of sentence 1 has had its own reading time
//  END    both sentences of a screen end where the next screen's first sentence starts; the last screen ends where the fade starts
const MARGIN = +(process.env.READ_MARGIN || 1.0);   // 1.0 = readcheck kuralı (karakter/12 + 1 sn)
const needRow = (s) => Math.max(s.length / 12 + 1, s.replace(/\s/g, '').length / 15 + 1.5);
const endOf = n => TL.at(n.bar, n.beat + n.bars_hold * 4), landOf = q => TL.at(q.bar, q.beat + .5);
let bad = 0; const fail = (m) => { bad++; console.log(m); };
for (const n of N.lines) {
  if (!['s1', 's2'].includes(n.slot)) fail(`SLOT ${n.id}: slot must be "s1" or "s2"`);
  if (!['cumle1', 'cumle2', 'kapanis'].includes(n.role)) fail(`ROLE ${n.id}: role must be cumle1 | cumle2 | kapanis`);
  if (n.rows.map(q => q.text).join(' ') !== n.text) fail(`ROWS ${n.id}: the rows do not spell the sentence`);
  if (n.rows.length > 2) fail(`ROWS ${n.id}: more than 2 rows`);
  if (n.text.split(/\s+/).length > 16) fail(`LONG ${n.id}: > 16 kelime`);
  for (const q of n.rows) { const got = endOf(n) - landOf(q), need = needRow(q.text); if (got < need * MARGIN) fail(`SHORT ${n.id} "${q.text}" need ${need.toFixed(2)} (×${MARGIN}) got ${got.toFixed(2)}`); }
}
const cards = [...new Set(N.lines.map(n => n.card))].sort((a, b) => a - b), same = (a, b) => Math.abs(a - b) < 1e-6;
const s1Of = c => N.lines.find(n => n.card === c && n.slot === 's1'), s2Of = c => N.lines.find(n => n.card === c && n.slot === 's2');
const needSentence = n => Math.max(n.text.length / 12 + 1, n.text.replace(/\s/g, '').length / 15 + 1.5);
console.log('okuma bütçesi (ekran: süre · 1. cümle: 2. cümleye kadar görünen / bütün cümle için gereken · 2. cümle: kalan / gereken):');
let needAll = 0;
cards.forEach((c, i) => {
  const a = s1Of(c), b = s2Of(c); if (!a) { fail(`CARD ${c}: no s1 sentence`); return; }
  const end = i + 1 < cards.length ? TL.at(s1Of(cards[i + 1]).bar, s1Of(cards[i + 1]).beat) : (FADE ? FADE.t0 : TL.dur);
  if (!same(endOf(a), end) || (b && !same(endOf(b), end))) fail(`END ekran ${c}: sentences must end at ${end.toFixed(3)} (next screen / fade), got ${endOf(a).toFixed(3)}${b ? ' / ' + endOf(b).toFixed(3) : ''}`);
  const t0 = TL.at(a.bar, a.beat), aLand = landOf(a.rows[a.rows.length - 1]), span = end - t0;
  if (b) {
    const b0 = TL.at(b.bar, b.beat);
    for (const q of a.rows) if (b0 - landOf(q) < needRow(q.text) - 1e-6) fail(`EARLY ${b.id}: starts ${(b0 - landOf(q)).toFixed(2)} s after "${q.text}" landed (row need ${needRow(q.text).toFixed(2)})`);
    const bLand = landOf(b.rows[b.rows.length - 1]);
    const na = needSentence(a), nb = needSentence(b); needAll += na + nb;
    console.log(`  ekran ${c}: ${span.toFixed(2)} sn · 1. cümle ${(b0 - aLand).toFixed(2)} / ${na.toFixed(2)} (%${(100 * (b0 - aLand) / na).toFixed(0)}) · 2. cümle ${(end - bLand).toFixed(2)} / ${nb.toFixed(2)} (%${(100 * (end - bLand) / nb).toFixed(0)})`);
  } else { const na = needSentence(a); needAll += na; console.log(`  ekran ${c}: ${span.toFixed(2)} sn · tek cümle ${(end - aLand).toFixed(2)} / ${na.toFixed(2)} (%${(100 * (end - aLand) / na).toFixed(0)})`); }
});
console.log(`  bütün cümleler arka arkaya: gereken ${needAll.toFixed(1)} sn / film ${TL.dur.toFixed(1)} sn (bilgi; sert kural satır başına SHORT/EARLY)`);
if (FADE) console.log(`  sönme ${FADE.t0.toFixed(3)} → ${FADE.t1.toFixed(3)} sn (${(FADE.t1 - FADE.t0).toFixed(2)} sn) · boş koyu zemin ${FADE.t1.toFixed(3)} → ${TL.dur.toFixed(3)} sn (${(TL.dur - FADE.t1).toFixed(2)} sn)`);
process.exit(bad ? 1 : 0);
