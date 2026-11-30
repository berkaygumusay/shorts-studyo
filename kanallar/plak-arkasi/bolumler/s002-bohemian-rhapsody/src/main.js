// Page contract: window.DUR, window.render(t) (deterministic), window.READY, window.EV, window.TEXTS.
// ?sig=0 hides the series künye (inside the narration block, at its bottom edge). ?tl=<file> times the film from another beat map (re-timing tests).
import { makeFilm } from './film.js';
import { layoutTitle } from './theatre.js';
const Q = new URLSearchParams(location.search);
const load = async (f) => { const r = await fetch(f, { cache: 'no-store' }); if (!r.ok) throw new Error(`${f}: HTTP ${r.status} — the film cannot be timed without it`); return r.json(); };
const [timeline, narration, texts, series] = await Promise.all([Q.get('tl') || 'timeline.json', 'script/narration.json', 'script/texts.json', 'script/series.json'].map(load));
const sample = narration.lines.map(l => l.text).join(' ') + texts.texts.map(l => l.text).join(' ');
const want = ['700 108px "Cinzel"', '500 54px "Archivo"', '700 80px "Archivo"', '600 34px "Archivo"', '600 74px "Cinzel"', '400 31px "Archivo"'];   // the last two: the end logo (src/endlogo.js)
await Promise.all(want.map(f => document.fonts.load(f, sample)));
await document.fonts.ready;
const bad = want.filter(f => !document.fonts.check(f, 'ŞİÂĞÇÖÜ’'));
if (bad.length) throw new Error('fonts failed to load: ' + bad.join(', '));
const cv = document.getElementById('c');
layoutTitle(cv.getContext('2d'));
// ?cover=1 (2026-11-18): publish/cover.jpg is drawn on its own by src/cover.js (no narration block, no künye, a larger title).
// This branch never returns, so the film's default path below runs exactly as before.
if (Q.get('cover') === '1') { const { startCover } = await import('./cover.js'); startCover(cv, { timeline }); await new Promise(() => {}); }
const F = makeFilm(cv, { timeline, narration, texts, series }, { sig: Q.get('sig') !== '0' });
window.SENT = F.SENT.map(L => ({ id: L.id, size: L.size, rows: L.rows.map(r => [r.text, Math.round(r.w), r.box.map(Math.round)]) }));
window.CAPSIZE = F.SIZE; window.WIDEST = F.WIDEST; window.KUNYE = F.KUNYE;
window.DUR = F.DUR;
window.EV = F.EV;
window.render = (t) => F.render(t);
window.TEXTS = (t) => F.texts(t);
F.render(0);
window.READY = true;
