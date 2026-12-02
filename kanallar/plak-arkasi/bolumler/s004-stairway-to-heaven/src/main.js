// Page contract: window.DUR, window.render(t) (deterministic), window.READY, window.EV, window.TEXTS.
// Default: the film (src/film.js). ?frame=cover|signature|ending renders a storyboard style frame instead (kept for reference).
// ?tl=<file> times the film from another beat map (re-timing tests).
// window.SCHEDULE: the mode and the sentence table actually used (for checks and review).
import { makeComp } from './comp.js';
import { renderScene } from './scene.js';
import { makeFrames } from './frames.js';
import { makeFilm } from './film.js';
const Q = new URLSearchParams(location.search);
const load = async (f) => { const r = await fetch(f, { cache: 'no-store' }); if (!r.ok) throw new Error(`${f}: HTTP ${r.status} — the film cannot be timed without it`); return r.json(); };
const [timeline, narration, texts, series] = await Promise.all([Q.get('tl') || 'timeline.json', 'script/narration.json', 'script/texts.json', 'script/series.json'].map(load));
// G15: the voice durations (audio/voice/dur.json, written by tools/tts_cartesia.py) drive the schedule when present.
// ?vdur=<file> uses a test file instead (inside the episode folder), ?vdur=none forces the reading schedule.
const vdur = Q.get('vdur') === 'none' ? null : await fetch(Q.get('vdur') || 'audio/voice/dur.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
const words = vdur && !Q.get('vdur') ? await fetch('audio/voice/words.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null) : null;
const vlead = words ? Object.fromEntries(Object.entries(words).map(([k, w]) => [k, w[0].start])) : {};
const sample = narration.lines.map(l => l.text).join(' ') + texts.texts.map(l => l.text).join(' ');
const want = ['600 108px "Cinzel"', '700 36px "Cinzel"', '400 54px "IM Fell English"', '500 50px "Cinzel"', '600 74px "Cinzel"', '400 31px "Archivo"'];   // 500 Cinzel: lining figures in sentences (type.js); the last two: the end logo
await Promise.all(want.map(f => document.fonts.load(f, sample)));
await document.fonts.ready;
const bad = want.filter(f => !document.fonts.check(f, 'ŞİÂĞÇÖÜ'));
if (bad.length) throw new Error('fonts failed to load: ' + bad.join(', '));
const cv = document.getElementById('gl');
const comp = makeComp(cv);
const mk = () => { const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; return c; };
const C = { G: mk(), S: mk(), L: mk(), R: mk(), O: mk() };
const Cx = {}; for (const k in C) Cx[k] = C[k].getContext('2d');
const data = { timeline, narration, texts, series, vdur, vlead };
// ?cover=1 (2026-11-18): publish/cover.jpg is drawn on its own by src/cover.js (no narration block, no künye, a larger title).
// This branch never returns, so the film's default path below runs exactly as before.
if (Q.get('cover') === '1') { const { startCover } = await import('./cover.js'); startCover(Cx, C, comp, data); await new Promise(() => {}); }
if (Q.get('frame')) {
  const F = makeFrames(data, Cx.O), frame = Q.get('frame');
  window.DUR = 4; window.EV = []; window.TEXTS = () => [];
  window.render = (t) => renderScene(Cx, C, comp, F[frame]());
} else {
  const F = makeFilm(Cx, C, comp, data);
  window.DUR = F.DUR; window.EV = F.EV;
  window.render = (t) => F.render(t);
  window.TEXTS = (t) => F.texts(t);
  window.FILM = F; window.SCHEDULE = F.SCH; window.KUNYE = F.KUNYE;
}
window.render(0);
window.READY = true;
