// newscenes.js · the four pictures of the fast version's new sentences (Hızlı sürüm pilotu, 2026-11-21), in the film's silkscreen
// travel-poster grammar: the same six inks + paper (hotel.js PAL), opaque flat fills, stepped bands instead of gradients, registration
// slips, overprint traps, no stroke(). Every scene fills the whole art area (the scene change pulls it in behind a blade) and keeps its
// key objects in y 180–1390 (the narration block covers y 1400 →).
// Timing: every function takes b = beats since the start of its sentence (film.js passes TL.pos(t) − TL.pos(start)); every discrete
// event is listed in the scene's *_EV table (b offsets on the half-beat grid) so film.js puts it in window.EV (beatcheck).
// No text is drawn here (no new on-screen text beyond the sentence; no logos, no real trophy, no lyrics).
import { paperSheet, ink, polyPath, rectPath, circlePath, ringPath, hash, clamp, lerp, mulberry } from './silk.js';
import { W, H, PAL, ART, INK_REG, paperFill, archPath } from './hotel.js';

const eo = x => 1 - Math.pow(1 - clamp(x), 3), eio = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const seg = (b, a, c) => clamp((b - a) / (c - a));
const pulse = (p) => { const f = p - Math.floor(p); return f < .12 ? f / .12 : Math.pow(1 - (f - .12) / .88, 2.4); };
const ell = (cx, cy, rx, ry, rot = 0) => { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); return p; };
// one ink layer, registration divided by the view's scale so the slip stays 1–3 px on screen
const mkL = (ctx, k = 1) => (part, key, extra = {}) => { const r = INK_REG[key] || [1.4, -.8]; ink(ctx, part, { color: PAL[key], reg: [r[0] / k, r[1] / k], sheen: 1, trap: 1, lw: 1.8 / k, trapOff: [2.2 / k, -1.6 / k], ...extra }); };
const view = (ctx, V) => ctx.setTransform(V.k, 0, 0, V.k, V.x, V.y);
const about = (k, cx, cy, dy = 0) => ({ k, x: cx * (1 - k), y: cy * (1 - k) + dy });
// stars knocked out of a sky ink (deterministic)
function stars(seed, n, y0, y1, keep = () => true) {
  const r = mulberry(seed), p = new Path2D();
  for (let i = 0; i < n; i++) { const x = ART[0] + 10 + r() * (ART[2] - 20), y = y0 + Math.pow(r(), 1.2) * (y1 - y0), s = r() < .88 ? 1.2 + r() * 1.2 : 2.4 + r(); if (!keep(x, y)) continue; p.moveTo(x + s, y); p.arc(x, y, s, 0, Math.PI * 2); p.closePath(); }
  return p;
}
// paper sound rings (the bell's motif): n arcs around (x, y), knocked out of whatever is under them
function soundRings(ctx, T, x, y, r0, n, a0, a1, w = 7, gap = 30) {
  for (let j = 0; j < n; j++) { const r = r0 + j * gap, p = new Path2D(); p.arc(x, y, r + w, a0, a1); p.arc(x, y, r, a1, a0, true); p.closePath(); paperFill(ctx, T, p); }
}

// ======================= s2c · the award: a spotlight on a stage, a brass gramophone on a plinth =======================
// Concept (three metaphors, picked the third): (1) a record turning gold under the press — reads as a sales award, not the Grammy;
// (2) a theatre marquee with lights — needs text; (3) the stage itself: curtains, a sunburst of stepped rings (the poster's sun,
// re-used as a spotlight) and in it a gramophone — the instrument of a "record" of the year — sounding paper rings like the hotel bell.
// It is a cabinet gramophone of our own drawing (box, record, crank, tulip horn), not the award's statuette. b: 0–4 beats.
export const AWARD_EV = [[.5, 'light'], [1, 'light'], [1.5, 'light'], [2, 'light'], [1, 'ring'], [2.5, 'cam'], [3, 'cam_end'], [3, 'flare'], [3.5, 'flare_end']];
const AC = [540, 700];                                               // the halo's centre (behind the horn)
export function drawAward(ctx, T, b) {
  const k = 1 + .05 * b / 4 + .04 * eo(seg(b, 2.5, 3)), V = about(k, 540, 860);
  ctx.save(); view(ctx, V); const L = mkL(ctx, k);
  paperSheet(ctx, T, ART[0], ART[1], ART[2], ART[3], .6);
  L({ path: rectPath(...ART), knock: stars(52, 70, 60, 420, (x) => x < 250 || x > 830) }, 'mid');
  // sunburst rays (far over the night), turning slowly; a hit on every beat widens them a little
  { const rays = new Path2D(), n = 18, rot = .035 * b + .09 * eio(seg(b, 2, 4)), wd = .07 + .012 * pulse(b);
    for (let i = 0; i < n; i++) { const a = rot + i * 2 * Math.PI / n; rays.moveTo(AC[0], AC[1]); rays.arc(AC[0], AC[1], 1400, a - wd, a + wd); rays.closePath(); }
    L({ path: rays }, 'far'); }
  // the halo: four stepped rings, printed one per half beat from the outside in (far, rose, peach, then bare paper) — the spotlight opens
  const fl = seg(b, 3, 3.5), flare = fl > 0 && fl < 1 ? Math.sin(Math.PI * fl) : 0;
  const RING = [['far', 430], ['rose', 350], ['peach', 272], ['paper', 196]];
  RING.forEach(([key, r], i) => {
    const s = seg(b, .5 + .5 * i, .5 + .5 * i + .25); if (s <= 0) return;
    const rr = r * (.86 + .14 * eo(s)) * (1 + .1 * flare + .015 * pulse(b)), p = circlePath(AC[0], AC[1], rr);
    if (key === 'paper') paperFill(ctx, T, p); else L({ path: p }, key);
  });
  // the curtains (rose drapes with near folds, stepped), the valance, the stage
  for (const sd of [-1, 1]) {
    const x0 = sd < 0 ? ART[0] : ART[0] + ART[2], wd = 190, drape = new Path2D();
    drape.moveTo(x0, ART[1]); drape.lineTo(x0 - sd * wd, ART[1]); drape.bezierCurveTo(x0 - sd * (wd - 20), 600, x0 - sd * (wd - 90), 980, x0 - sd * (wd - 40), 1190); drape.lineTo(x0, 1190); drape.closePath();
    L({ path: drape }, 'rose');
    const folds = new Path2D();
    for (let j = 0; j < 4; j++) { const fx = x0 - sd * (26 + j * 44); folds.moveTo(fx, ART[1]); folds.lineTo(fx - sd * 12, ART[1]); folds.bezierCurveTo(fx - sd * 8, 600, fx - sd * (40 + j * 14), 980, fx - sd * (12 + j * 8), 1190); folds.lineTo(fx + sd * 2, 1190); folds.bezierCurveTo(fx - sd * (26 + j * 12), 980, fx + sd * 2, 600, fx, ART[1]); folds.closePath(); }
    ctx.save(); ctx.clip(drape); L({ path: folds }, 'near'); ctx.restore();
  }
  { const val = new Path2D(); val.moveTo(ART[0], ART[1]); val.lineTo(ART[0] + ART[2], ART[1]); val.lineTo(ART[0] + ART[2], 150);
    for (let i = 8; i >= 0; i--) { const x1 = ART[0] + ART[2] * i / 9, x0 = ART[0] + ART[2] * (i + 1) / 9; val.quadraticCurveTo((x0 + x1) / 2, 214, x1, 150); }
    val.closePath(); L({ path: val }, 'rose');
    const fringe = new Path2D(); for (let i = 0; i < 9; i++) { const cx = ART[0] + ART[2] * (i + .5) / 9; fringe.addPath(circlePath(cx, 190, 9)); } L({ path: fringe }, 'peach');
    L({ path: rectPath(ART[0], 128, ART[2], 12) }, 'peach'); }
  L({ path: rectPath(ART[0], 1190, ART[2], 400) }, 'near');           // the stage floor, its lit lip, stepped boards
  L({ path: rectPath(ART[0], 1190, ART[2], 14) }, 'peach');
  { const st = new Path2D(); [[1236, 20], [1284, 13], [1324, 8], [1356, 5]].forEach(([y, h]) => st.rect(ART[0], y, ART[2], h)); L({ path: st }, 'far'); }
  paperFill(ctx, T, ell(540, 1206, 300 * (1 + .04 * flare), 20));    // the spot's pool on the stage
  // the plinth
  L({ path: rectPath(392, 1056, 296, 140) }, 'near'); L({ path: rectPath(392, 1056, 296, 18) }, 'far'); L({ path: rectPath(392, 1120, 296, 22) }, 'rose');
  // the gramophone: cabinet, record (a glint turns with it), crank, the neck and the tulip horn opening up-right
  L({ path: rectPath(430, 930, 220, 126) }, 'near');
  L({ path: rectPath(430, 930, 220, 14) }, 'peach'); L({ path: rectPath(452, 968, 176, 64), knock: rectPath(462, 978, 156, 44) }, 'peach');
  L({ path: polyPath([[650, 988], [700, 980], [704, 992], [654, 1000]]) }, 'peach'); L({ path: circlePath(706, 986, 11) }, 'near');
  L({ path: ell(540, 918, 108, 20) }, 'near');
  { const a = Math.PI * .5 * b, glint = new Path2D(); glint.ellipse(540, 918, 96, 16, 0, a, a + .5); glint.ellipse(540, 918, 70, 11, 0, a + .5, a, true); glint.closePath(); paperFill(ctx, T, glint); }
  L({ path: ell(540, 916, 26, 6) }, 'sun', { trap: 0 });
  // the horn: a tapered neck from the back of the cabinet up to the throat, then one tulip flaring to its mouth (seen at an angle)
  const TH = [575, 655], HM = [700, 512], hr = 150, ax = Math.atan2(HM[1] - TH[1], HM[0] - TH[0]), d = [Math.cos(ax), Math.sin(ax)], n = [-d[1], d[0]];
  { const neck = new Path2D(); neck.moveTo(470, 914); neck.bezierCurveTo(440, 820, 470, 720, TH[0] - n[0] * 13, TH[1] - n[1] * 13); neck.lineTo(TH[0] + n[0] * 13, TH[1] + n[1] * 13); neck.bezierCurveTo(500, 740, 500, 820, 504, 914); neck.closePath(); L({ path: neck }, 'peach'); }
  { const P = (u, v) => [TH[0] + d[0] * u + n[0] * v, TH[1] + d[1] * u + n[1] * v], len = Math.hypot(HM[0] - TH[0], HM[1] - TH[1]), tul = new Path2D();
    tul.moveTo(...P(0, 13)); tul.quadraticCurveTo(...P(len * .72, 22), ...P(len, hr)); tul.lineTo(...P(len, -hr)); tul.quadraticCurveTo(...P(len * .72, -22), ...P(0, -13)); tul.closePath();
    L({ path: tul }, 'peach');
    const sh = new Path2D(); sh.moveTo(...P(4, 4)); sh.quadraticCurveTo(...P(len * .72, 10), ...P(len, hr * .55)); sh.lineTo(...P(len, hr * .2)); sh.quadraticCurveTo(...P(len * .7, 2), ...P(4, -2)); sh.closePath(); L({ path: sh }, 'rose', { trap: 0 }); }
  const mr = Math.atan2(n[1], n[0]);
  L({ path: ell(HM[0], HM[1], hr, hr * .5, mr) }, 'peach');
  L({ path: ell(HM[0] + d[0] * 6, HM[1] + d[1] * 6, hr * .84, hr * .4, mr) }, 'near');
  L({ path: ell(HM[0] - d[0] * 2, HM[1] - d[1] * 2, hr * .38, hr * .18, mr) }, 'sun', { trap: 0 });
  // the horn sounds: paper rings out of its mouth, one more on every half beat from b = 1
  if (b >= 1) { const q = Math.floor(2 * (b - 1)), f = 2 * (b - 1) - q; ctx.save(); ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], 1180 - ART[1]); ctx.clip(); soundRings(ctx, T, HM[0], HM[1], hr * .7 + 30 + 26 * f, 1 + q % 3, ax - 1.05, ax + 1.05, 7, 34); ctx.restore(); }
  ctx.restore();
}

// ======================= y1a · Malibu: a beach house on stilts at dusk, a 12-string guitar on its deck =======================
// Concept: (1) a chord diagram printed on the sky — reads as a lesson, and is text-like; (2) the guitar alone on paper — loses the
// "rented beach house"; (3) chosen: a travel poster of the place — dusk bands, the sun going into the ocean (the hotel poster's sun,
// now on the Pacific), the house's windows lighting, and the 12-string leaning on the deck rail in front: every beat one chord
// (the strings shiver, paper rings leave the sound hole). b: 0–6.5 beats.
export const BEACH_EV = [[1, 'light'], [1.5, 'light'], [2, 'light'], [2.5, 'light'], [2, 'strum'], [3, 'strum'], [4, 'strum'], [5, 'strum'], [6, 'strum'], [3.5, 'cam'], [4.5, 'cam_end']];
const HZB = 790;                                                      // the horizon
const GT = { x: 730, y: 1176, a: -.16, s: .78 };                              // the guitar: lower-bout centre, lean (rad from vertical)
export function drawBeach(ctx, T, b) {
  const k = 1 + .05 * b / 6.5 + .11 * eo(seg(b, 3.5, 4.5)), V = about(k, 780, 1060);   // on 3,5 the camera steps in to the guitar as the sentence names it; the headstock and its twelve pegs stay below y 200
  ctx.save(); view(ctx, V); const L = mkL(ctx, k);
  paperSheet(ctx, T, ART[0], ART[1], ART[2], ART[3], .6);
  // dusk sky: night at the top, stepped down to rose and peach at the horizon (no gradient: flat bands, thinning stripes)
  L({ path: rectPath(...ART), knock: stars(77, 90, 50, 470) }, 'mid');
  L({ path: rectPath(ART[0], 470, ART[2], HZB - 470) }, 'far');
  { const s = new Path2D(); [[430, 14], [452, 8]].forEach(([y, h]) => s.rect(ART[0], y, ART[2], h)); L({ path: s }, 'far'); }
  L({ path: rectPath(ART[0], 610, ART[2], HZB - 610) }, 'rose');
  { const s = new Path2D(); [[580, 12], [598, 6]].forEach(([y, h]) => s.rect(ART[0], y, ART[2], h)); L({ path: s }, 'rose'); }
  L({ path: rectPath(ART[0], 712, ART[2], HZB - 712) }, 'peach');
  { const s = new Path2D(); [[688, 11], [703, 5]].forEach(([y, h]) => s.rect(ART[0], y, ART[2], h)); L({ path: s }, 'peach'); }
  // the sun sinking into the sea (the accent), a slow drop over the whole sentence
  { const r = 74 * (1 + .05 * pulse(b)), sy = HZB + 40 * b / 6.5, sun = new Path2D(); ctx.save(); ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], HZB - ART[1]); ctx.clip(); sun.arc(470, sy, r, 0, Math.PI * 2); ink(ctx, { path: sun }, { color: PAL.sun, reg: [1.6 / k, -1.2 / k], sheen: 1, trap: 1, lw: 1.8 / k }); ctx.restore(); }
  // the ocean: far, then stepped mid toward us; paper glint bars under the sun, moving one step on every half beat
  L({ path: rectPath(ART[0], HZB, ART[2], 1110 - HZB) }, 'far');
  { const s = new Path2D(); [[880, 16], [930, 26], [990, 40], [1050, 60]].forEach(([y, h]) => s.rect(ART[0], y, ART[2], h)); L({ path: s }, 'mid'); }
  { const q = Math.floor(2 * b), g = new Path2D();
    for (let i = 0; i < 16; i++) { const y = HZB + 8 + i * i * 1.25 + i * 6, w = 40 + i * 10 + 30 * hash(i * 3.1 + q * .7), x = 470 + (hash(i * 7.7 + q * 1.3) - .5) * (30 + i * 9); g.rect(x - w / 2, y, w, 3 + i * .45); }
    paperFill(ctx, T, g); }
  // the beach and the surf line (paper foam, in and out on the beat)
  L({ path: rectPath(ART[0], 1100, ART[2], 400) }, 'far');
  { const fo = new Path2D(), sh = 10 * Math.sin(Math.PI * b), y0 = 1100 + sh; fo.moveTo(ART[0], y0); for (let x = 0; x <= ART[2]; x += 40) fo.lineTo(ART[0] + x, y0 + 7 * Math.sin(x / 70 + b)); fo.lineTo(ART[0] + ART[2], y0 + 13); for (let x = ART[2]; x >= 0; x -= 40) fo.lineTo(ART[0] + x, y0 + 13 + 5 * Math.sin(x / 50 - b)); fo.closePath(); paperFill(ctx, T, fo); }
  // the beach house on stilts (near silhouette, far shade side), four windows lighting one per half beat
  { const wall = rectPath(96, 640, 360, 290), roof = polyPath([[70, 652], [276, 486], [482, 652], [482, 672], [70, 672]]);
    L({ path: wall }, 'near'); L({ path: rectPath(380, 640, 76, 290) }, 'far'); L({ path: roof }, 'near'); L({ path: rectPath(70, 652, 412, 10) }, 'far');
    const st = new Path2D(); for (const x of [112, 196, 280, 364, 440]) st.rect(x, 928, 14, 180); st.rect(96, 1000, 360, 10); L({ path: st }, 'near');
    const deck = new Path2D(); deck.rect(70, 918, 420, 16); for (let x = 80; x < 490; x += 34) deck.rect(x, 880, 7, 40); deck.rect(70, 874, 420, 9); L({ path: deck }, 'near');
    const wins = [[124, 702, 70, 92], [222, 702, 70, 92], [320, 702, 52, 92], [176, 822, 60, 50]];
    wins.forEach(([x, y, w, h], i) => { const on = b >= 1 + .5 * i; L({ path: rectPath(x, y, w, h) }, on ? 'peach' : 'mid'); if (on) { const bars = new Path2D(); bars.rect(x + w / 2 - 3, y, 6, h); bars.rect(x, y + h / 2 - 3, w, 6); L({ path: bars }, 'near', { trap: 0, sheen: 0 }); } });
    const chim = rectPath(360, 520, 34, 80); L({ path: chim }, 'near'); }
  // the deck we stand on: rail across the frame, balusters, planks down to the block
  L({ path: rectPath(ART[0], 1236, ART[2], 400) }, 'near');
  { const pl = new Path2D(); [[1262, 10], [1300, 7], [1332, 5], [1360, 4]].forEach(([y, h]) => pl.rect(ART[0], y, ART[2], h)); L({ path: pl }, 'far'); }
  { const r = new Path2D(); r.rect(ART[0], 1150, ART[2], 22); for (let x = 60; x < 1040; x += 58) r.rect(x, 1170, 12, 70); L({ path: r }, 'near'); L({ path: rectPath(ART[0], 1150, ART[2], 6) }, 'far'); }
  drawGuitar(ctx, T, L, b, k);
  ctx.restore();
}
function drawGuitar(ctx, T, L, b, k) {
  const strum = b >= 2 ? b - Math.floor(b) : 1, hit = b >= 2 && b < 7 ? Math.pow(1 - strum, 2) : 0;
  ctx.save(); ctx.translate(GT.x, GT.y); ctx.rotate(GT.a); ctx.scale(GT.s, GT.s);   // the whole guitar (headstock and its 12 pegs) inside y ≥ ~250
  // the body: lower bout, upper bout, waist (one outline), its binding a dark rim behind
  const body = (g) => { const p = new Path2D(); p.ellipse(0, 0, 162 + g, 150 + g, 0, 0, Math.PI * 2); p.moveTo(122 + g, -214); p.ellipse(0, -214, 122 + g, 112 + g, 0, 0, Math.PI * 2); p.moveTo(110 + g, -110); p.ellipse(0, -110, 110 + g, 70 + g, 0, 0, Math.PI * 2); return p; };
  L({ path: body(7) }, 'near'); L({ path: body(0) }, 'peach');
  L({ path: polyPath([[-160, 10], [-150, -60], [-120, -170], [-112, 40]]) }, 'rose', { trap: 0 });    // the shaded side of the top (stepped, not a gradient)
  // the neck and the headstock with its twelve pegs, six a side
  L({ path: rectPath(-24, -880, 48, 620) }, 'near');
  L({ path: polyPath([[-40, -1100], [40, -1100], [34, -880], [-34, -880]]) }, 'near');
  { const pegs = new Path2D(); for (let i = 0; i < 6; i++) { const y = -1086 + i * 34; pegs.addPath(circlePath(-54, y, 10)); pegs.addPath(circlePath(54, y, 10)); } L({ path: pegs }, 'peach'); }
  { const fr = new Path2D(); for (let i = 0; i < 9; i++) fr.rect(-24, -860 + i * 58 * (1 - i * .03), 48, 4); paperFill(ctx, T, fr); }
  // the sound hole and its rosette
  L({ path: ringPath(0, -164, 48, 62) }, 'rose'); L({ path: circlePath(0, -164, 48) }, 'near');
  // the bridge and the twelve strings (six pairs; paper fills, they shiver after each chord)
  L({ path: rectPath(-70, 40, 140, 24) }, 'near');
  { const s = new Path2D(); for (let i = 0; i < 6; i++) for (const d of [-4, 3]) { const x = -18 + i * 7.2 + d * .55, wob = hit * 3 * Math.sin(i * 2.1 + d + b * 40); s.moveTo(x - .9, 44); s.lineTo(x + .9, 44); s.quadraticCurveTo(x + .9 + wob, -400, x + .6, -1080); s.lineTo(x - .6, -1080); s.quadraticCurveTo(x - .9 + wob, -400, x - .9, 44); s.closePath(); } paperFill(ctx, T, s); }
  // the chord: paper rings leave the sound hole on every beat from b = 2
  if (b >= 2 && b < 7) { ctx.save(); ctx.beginPath(); ctx.rect(-600, -1400, 1200, 1500); ctx.clip(inverse0(body(9)), 'evenodd'); soundRings(ctx, T, 0, -164, 180 + 90 * eo(strum), 2, 0, Math.PI * 2, 8, 46); ctx.restore(); }
  ctx.restore();
}
const inverse0 = (p) => { const q = new Path2D(); q.rect(-4e4, -4e4, 8e4, 8e4); q.addPath(p); return q; };

// ======================= y1b · the demo: a reel-to-reel tape turning, two pencils writing on one sheet =======================
// Concept: (1) a cassette with a hand-written label — would need the title as text on screen; (2) a studio with a band — five
// figures, unreadable at 375 px; (3) chosen: the working tape and the working sheet — the reels turn (the demo), the needles kick on the
// beat, and below them two pencils (peach, rose: two writers) take turns writing illegible lines on bare paper. The camera tilts from the
// tape to the sheet halfway, on the second half of the sentence (the lyrics). b: 0–6 beats.
export const DEMO_EV = [[.5, 'pull'], [1, 'pull'], [1.5, 'pull'], [2, 'pull'], [2.5, 'pull'], [3, 'pull'], [3.5, 'pull'], [4, 'pull'], [4.5, 'pull'], [5, 'pull_end'], [3, 'cam'], [4, 'cam_end']];
const REEL = [[318, 470], [762, 470]], RR = 168;
export function drawDemo(ctx, T, b) {
  const tilt = eio(seg(b, 3, 4)), k = 1 + .04 * b / 6 + .16 * tilt, V = about(k, 540, 1150, -120 * tilt);
  ctx.save(); view(ctx, V); const L = mkL(ctx, k);
  paperSheet(ctx, T, ART[0], ART[1], ART[2], ART[3], .6);
  L({ path: rectPath(...ART) }, 'mid');                                // the room at night
  { const s = new Path2D(); for (let x = 60; x < 1040; x += 120) s.rect(x, ART[1], 40, 960); L({ path: s }, 'far'); }   // wall panels (stepped stripes)
  L({ path: rectPath(ART[0], 960, ART[2], 600) }, 'near');            // the desk
  L({ path: rectPath(ART[0], 960, ART[2], 12) }, 'rose');
  // the deck
  L({ path: rectPath(96, 232, 888, 690) }, 'near'); L({ path: rectPath(110, 246, 860, 662) }, 'far');
  L({ path: rectPath(110, 246, 860, 16) }, 'peach');
  const rot = Math.PI * 2 * .3 * b;                                    // the reels turn (a third of a turn per beat)
  REEL.forEach(([x, y], i) => {
    const pack = i ? 70 + 26 * b / 6 : 128 - 26 * b / 6;              // the tape moves from the left reel to the right one
    L({ path: circlePath(x, y, RR + 6) }, 'near');
    const fl = new Path2D(); fl.arc(x, y, RR, 0, Math.PI * 2);
    for (let j = 0; j < 3; j++) { const a = rot * (i ? 1 : 1.2) + j * 2 * Math.PI / 3; const win = new Path2D(); win.moveTo(x + Math.cos(a - .38) * 52, y + Math.sin(a - .38) * 52); win.arc(x, y, RR - 20, a - .5, a + .5); win.arc(x, y, 52, a + .38, a - .38, true); win.closePath(); fl.addPath(win); }
    ctx.save(); ctx.clip(circlePath(x, y, RR)); L({ path: circlePath(x, y, pack) }, 'near'); ctx.restore();
    ink(ctx, { path: fl, rule: 'evenodd' }, { color: PAL.peach, reg: [INK_REG.peach[0] / k, INK_REG.peach[1] / k], sheen: 1, trap: 1, lw: 1.8 / k });
    L({ path: circlePath(x, y, 30) }, 'rose'); L({ path: circlePath(x, y, 10) }, 'near');
  });
  // the tape: off the left pack, round two guides, across the head, round two guides, onto the right pack
  { const tp = new Path2D(); tp.rect(318 - 3, 600, 6, 110); tp.rect(318, 708, 444, 8); tp.rect(762 - 3, 560, 6, 150); L({ path: tp }, 'near', { trap: 0 });
    const gd = new Path2D(); for (const x of [318, 430, 650, 762]) gd.addPath(circlePath(x, 712, 13)); L({ path: gd }, 'peach');
    L({ path: rectPath(500, 682, 80, 50) }, 'rose'); L({ path: rectPath(510, 692, 60, 12) }, 'near'); }
  // two level meters: paper faces, a rose scale, the needle kicks on every beat
  [[300, 816], [780, 816]].forEach(([x, y], i) => {
    L({ path: rectPath(x - 86, y - 50, 172, 84) }, 'near'); paperFill(ctx, T, rectPath(x - 78, y - 42, 156, 68));
    const sc = new Path2D(); sc.arc(x, y + 34, 62, Math.PI * 1.15, Math.PI * 1.85); sc.arc(x, y + 34, 56, Math.PI * 1.85, Math.PI * 1.15, true); sc.closePath(); L({ path: sc }, 'rose', { trap: 0 });
    const a = Math.PI * (1.22 + .5 * (.25 + .6 * pulse(b + i * .5) * (b > .5 ? 1 : 0))), nd = polyPath([[x - 2.5, y + 34], [x + 2.5, y + 34], [x + Math.cos(a) * 64 + 1, y + 34 + Math.sin(a) * 64], [x + Math.cos(a) * 64 - 1, y + 34 + Math.sin(a) * 64]]);
    L({ path: nd }, 'near', { trap: 0 });
  });
  { const bt = new Path2D(); for (let i = 0; i < 5; i++) bt.rect(420 + i * 52, 800, 36, 26); L({ path: bt }, 'peach'); }
  L({ path: circlePath(540, 870, 11 * (1 + .25 * pulse(2 * b))) }, 'sun', { trap: 0 });   // the record lamp, blinking on the half beat
  // the sheet on the desk (bare paper, a near shadow), its illegible lines written by two pencils in turn
  const SH = [236, 1000, 608, 420], rot2 = -.035;
  ctx.save(); ctx.translate(SH[0] + SH[2] / 2, SH[1] + SH[3] / 2); ctx.rotate(rot2); ctx.translate(-(SH[0] + SH[2] / 2), -(SH[1] + SH[3] / 2));
  L({ path: rectPath(SH[0] + 10, SH[1] + 12, SH[2], SH[3]) }, 'mid', { trap: 0 });
  paperFill(ctx, T, rectPath(...SH));
  L({ path: rectPath(SH[0] + 54, SH[1], 4, SH[3]) }, 'rose', { trap: 0, sheen: 0 });   // the margin rule
  const ROWS = 9, ly = (r) => SH[1] + 50 + r * 40;
  let pen = null;
  for (let r = 0; r < ROWS; r++) {
    const s0 = .5 + .5 * r, pr = seg(b, s0, s0 + .5); if (pr <= 0) break;
    const x0 = SH[0] + 74, len = (SH[2] - 120) * (.62 + .36 * hash(r * 5.3 + 2)), x1 = x0 + len * pr, y = ly(r), sc = new Path2D();
    // a scribble: a wavy ribbon whose height wanders — illegible strokes, no letters
    const n = Math.max(2, Math.floor((x1 - x0) / 5)); const top = [], bot = [];
    for (let j = 0; j <= n; j++) { const x = x0 + (x1 - x0) * j / n, w = 2.2 + 1.4 * hash(j * .37 + r), h = 9 * Math.sin(j * 1.9 + r) * (hash(Math.floor(j / 6) + r * 11) > .3 ? 1 : .2); top.push([x, y + h - w]); bot.push([x, y + h + w]); }
    sc.moveTo(...top[0]); for (const p of top) sc.lineTo(...p); for (let j = bot.length - 1; j >= 0; j--) sc.lineTo(...bot[j]); sc.closePath();
    L({ path: sc }, 'near', { trap: 0, sheen: 0, lw: 1 });
    if (pr < 1) pen = { x: x1, y: y + 9 * Math.sin(n * 1.9 + r), who: r % 2 };
  }
  ctx.restore();
  // the two pencils: the one writing sits on its line; the other rests on the desk on its side of the sheet
  const pencil = (x, y, a, key) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); L({ path: polyPath([[0, 0], [16, -30], [-4, -38]]) }, 'peach'); L({ path: polyPath([[0, 0], [7, -13], [-2, -16]]) }, 'near', { trap: 0 }); L({ path: rectPath(-6, -300, 26, 266) }, key); L({ path: rectPath(-6, -330, 26, 30) }, 'far'); ctx.restore(); };
  const restA = [150, 1384], restB = [892, 1384];   // the idle pencil lies on the desk beside the sheet (inside the frame, clear of the lower-right button column)
  if (pen && pen.who === 0) pencil(pen.x, pen.y, .5, 'peach'); else pencil(...restA, .2, 'peach');
  if (pen && pen.who === 1) pencil(pen.x, pen.y, .5, 'rose'); else pencil(...restB, -.14, 'rose');
  ctx.restore();
}
