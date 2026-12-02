// Page contract: window.DUR, window.render(t) (deterministic), window.READY, window.EV, window.TEXTS.
// ?sig=0 hides the series künye inside the narration block (default: shown). ?tl=<file> times the film from another beat map (re-timing tests).
import { makeFilm } from './film.js';
const Q = new URLSearchParams(location.search);
const load = async (f) => { const r = await fetch(f, { cache: 'no-store' }); if (!r.ok) throw new Error(`${f}: HTTP ${r.status} — the film cannot be timed without it`); return r.json(); };
const [timeline, narration, texts, series] = await Promise.all([Q.get('tl') || 'timeline.json', 'script/narration.json', 'script/texts.json', 'script/series.json'].map(load));
const sample = narration.lines.map(l => l.text).join(' ') + texts.texts.map(l => l.text).join(' ');
await Promise.all([
  document.fonts.load(`900 100px ArchivoV`, sample),
  document.fonts.load(`700 60px ArchivoV`, sample),
  document.fonts.load(`600 40px ArchivoV`, sample),
  document.fonts.load('600 74px "Cinzel"'), document.fonts.load('700 40px "Cinzel"'), document.fonts.load('400 31px "Archivo"'),   // the end logo (src/endlogo.js)
]);
await document.fonts.ready;
// ?cover=1 (2026-11-18): publish/cover.jpg is drawn on its own by src/cover.js (no narration block, no künye, a larger title).
// This branch never returns, so the film's default path below runs exactly as before.
if (Q.get('cover') === '1') { const { startCover } = await import('./cover.js'); startCover(document.getElementById('c'), { timeline, texts }); await new Promise(() => {}); }
const F = makeFilm(document.getElementById('c'), { timeline, narration, texts, series }, { sig: Q.get('sig') !== '0' });
window.FONTCHECK = F.M; window.CARDS = F.CARDS.map(c => ({ card: c.id, size: c.size, ls: c.ls, lift: c.lift, rows: c.rows.map(r => [r.text, Math.round(r.w), r.box.map(Math.round)]) })); window.CAPSIZE = F.SIZE; window.KUNYE = F.KUNYE;
window.DUR = F.DUR;
window.EV = F.EV;
window.render = (t) => F.render(t);
window.TEXTS = (t) => F.texts(t);
window.READY = true;
