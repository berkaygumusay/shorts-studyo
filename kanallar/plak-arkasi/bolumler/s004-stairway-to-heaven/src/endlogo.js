// endlogo.js · the series logo in the film's last beat, the G5 "logo space" (BRAND.md item 5; same drawing as brand/logo/index.html
// ?fmt=end: the record R 300 on x 540, the wordmark 74 px + @handle 440 px below its centre, fading in with an ease-out cubic).
// Placement for the 2026-11-17 layout: cy 790 instead of the brand page's H·0.43 (826), so the whole mark — handle included — ends at
// y ≈ 1361, inside the picture area (y 180–1390), clear of the (by then empty) block zone y 1400–1680 and of Instagram's caption rows
// (y ≥ 1745); the record's top is y 490, far under the top UI (y ≤ 171); the wordmark spans about x 210–870 (left of the button column).
// The film's own dark ground is left as it is (the caller draws this over its finished fade). Timing is the caller's, from the
// timeline: u = 0..1 over LOGO.inBeats beats from the logo's beat, tb = beats since that beat (the record's sheen drifts with it).
// The two strings are the ones logo.js prints (NAME, HANDLE there); they are repeated here only to report their boxes in TEXTS.
import { drawRecord, drawWordmark } from './logo.js';
export const LOGO = { cx: 540, cy: 790, R: 300, word: 74, wordDy: 440, inBeats: .5 };
const easeOut = (x) => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3);
export function drawEndLogo(g, u, tb) {
  const a = easeOut(u); if (a <= 0) return;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = a; g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.letterSpacing = '0px';
  drawRecord(g, LOGO.cx, LOGO.cy, LOGO.R, { t: tb });
  drawWordmark(g, LOGO.cx, LOGO.cy + LOGO.wordDy, { size: LOGO.word, handle: true });
  g.restore();
}
// screen boxes of the wordmark and the handle (reported as pass:true in TEXTS: a brand end card, not text to be timed)
export function logoBoxes(g) {
  const S = LOGO.word, y = LOGO.cy + LOGO.wordDy, out = [];
  const box = (text, font, ls, y0) => {
    g.save(); g.font = font; g.letterSpacing = ls + 'px'; g.textAlign = 'center'; g.textBaseline = 'top';
    const m = g.measureText(text); g.restore();
    const w = m.width - ls;   // the trailing letter space is not ink
    return { text, box: [LOGO.cx - m.width / 2, y0 - m.actualBoundingBoxAscent, LOGO.cx - m.width / 2 + w, y0 + m.actualBoundingBoxDescent] };
  };
  out.push({ id: 'logo_name', ...box('PLAK ARKASI', `600 ${S}px "Cinzel"`, S * .08, y) });
  out.push({ id: 'logo_handle', ...box('@plak.arkasi', `400 ${S * .42}px "Archivo"`, S * .02, y + S * 1.35) });
  return out;
}
