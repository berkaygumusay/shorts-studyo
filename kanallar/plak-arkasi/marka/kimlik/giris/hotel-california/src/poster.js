// poster.js · "Hotel California" intro page (Şarkıların Hikâyeleri No. 003), silkscreen travel poster, 1080×1920.
// Concept: the travel-poster sunset has moved inside the hotel. Outside: night, stepped indigo sky.
// Inside the arched door: the sunset bands as nested arches (an endless corridor), the sun set at its far end,
// the paper road running straight into it. Every element is one ink layer printed by a named pull.
import { makeTextures, paperSheet, ink, wipeRegion, wipeFront, squeegee, inkFinish, polyPath, circlePath, rectPath, unionPath, bandSteps, hex2rgb, mulberry, hash, clamp, lerp } from './silk.js';

export const W = 1080, H = 1920;
export const PAPER = '#F2E7D1';
// six inks, by role (STYLE.md §3). Paper is the seventh "colour" and the brightest.
export const PAL = {
  mid: '#25214D',     // night sky (deep)
  far: '#54468A',     // lower sky bands, the hotel's shade faces, far ground
  near: '#15112A',    // foreground ground, windows, bell, door reveal (darkest)
  rose: '#DD5266',    // sky2 role: the sunset bands, outer — only inside the door
  peach: '#F5BF85',   // sky1 role: the sunset bands, inner — and the printed type
  sun: '#F08A1C',     // accent: the sun, once
};
export const FONT = 'ArchivoV';

// ---------------- geometry ----------------
const ART = [40, 40, W - 80, H - 80];            // art area inside a paper border
const VP = [540, 1272];                          // vanishing point = where the sun sits, at the far end of the corridor
const DOOR = { x0: 356, x1: 724, top: 860, base: 1400 };   // the arched door (semicircular head)
const HZ = 1272;                                 // true horizon (eye level), seen only at the sheet's edges
const FAC = { x0: 96, x1: 984, top: 940, base: 1400 };   // the façade wall

function archPath(x0, x1, top, base, p = new Path2D()) {
  const r = (x1 - x0) / 2, cx = (x0 + x1) / 2, spring = top + r;
  p.moveTo(x0, base); p.lineTo(x0, spring); p.arc(cx, spring, r, Math.PI, 0); p.lineTo(x1, base); p.closePath();
  return p;
}
// door arch scaled about the vanishing point (s = 1 → the door itself; s → 0 → the far end)
function arch(s) {
  const f = (x, c) => c + (x - c) * s;
  return [f(DOOR.x0, VP[0]), f(DOOR.x1, VP[0]), f(DOOR.top, VP[1]), f(DOOR.base, VP[1])];
}
function ringBetween(s0, s1) {               // the band between two nested arches (outer s0 > inner s1), as path + knock
  return { path: archPath(...arch(s0)), knock: archPath(...arch(s1)) };
}

// road / corridor floor: a trapezoid from the vanishing point to the bottom of the sheet
const ROAD_HALF_AT_DOOR = 86;
function roadX(y) { return ROAD_HALF_AT_DOOR * (y - VP[1]) / (DOOR.base - VP[1]); }
function roadPath(y0 = VP[1], y1 = H + 20) { return polyPath([[VP[0] - roadX(y0), y0], [VP[0] + roadX(y0), y0], [VP[0] + roadX(y1), y1], [VP[0] - roadX(y1), y1]]); }

// the Mission façade silhouette: wall + curvilinear parapet + bell gable (espadaña) + corner piers
function facadePath() {
  const p = new Path2D(), { x0, x1, top, base } = FAC;
  p.moveTo(x0, base); p.lineTo(x0, top - 40);                  // left pier
  p.lineTo(x0 + 70, top - 40); p.lineTo(x0 + 70, top);
  // parapet: S-curves rising to the gable shoulders
  p.lineTo(250, top);
  p.bezierCurveTo(300, top, 300, top - 64, 352, top - 64);
  p.lineTo(388, top - 64);
  p.bezierCurveTo(420, top - 64, 418, top - 120, 450, top - 120);
  // bell gable: straight sides, a rounded cap
  p.lineTo(462, top - 120); p.lineTo(462, 790);
  p.arc(540, 790, 78, Math.PI, 0); 
  p.lineTo(618, top - 120); p.lineTo(630, top - 120);
  p.bezierCurveTo(662, top - 120, 660, top - 64, 692, top - 64);
  p.lineTo(728, top - 64);
  p.bezierCurveTo(780, top - 64, 780, top, 830, top);
  p.lineTo(x1 - 70, top); p.lineTo(x1 - 70, top - 40); p.lineTo(x1, top - 40);
  p.lineTo(x1, base); p.closePath();
  return p;
}
const BELL_OPEN = [504, 576, 736, 808];   // x0, x1, top, base of the bell opening in the gable
function bellPath() {
  const p = new Path2D(), cx = 540, y = 756, k = 1.25;
  p.rect(cx - 2.5, y - 6, 5, 8);
  p.moveTo(cx - 8 * k, y); p.bezierCurveTo(cx - 11 * k, y + 5 * k, cx - 11 * k, y + 16 * k, cx - 19 * k, y + 26 * k); p.lineTo(cx + 19 * k, y + 26 * k);
  p.bezierCurveTo(cx + 11 * k, y + 16 * k, cx + 11 * k, y + 5 * k, cx + 8 * k, y); p.closePath();
  p.moveTo(cx + 5, y + 31 * k); p.arc(cx, y + 31 * k, 5, 0, Math.PI * 2); p.closePath();
  p.rect(BELL_OPEN[0] - 4, y - 10, BELL_OPEN[1] - BELL_OPEN[0] + 8, 4);   // the beam
  return p;
}
const WINDOWS = [[164, 252, 1060, 1240], [828, 916, 1060, 1240]];

export function buildScene() {
  const r = mulberry(31);
  // ---- sky (mid) with stars knocked out to paper; the lower sky stepped into `far`
  const sky = rectPath(ART[0], ART[1], ART[2], HZ - ART[1] + 4);
  const stars = new Path2D();
  for (let k = 0; k < 120; k++) {
    const x = ART[0] + 10 + r() * (ART[2] - 20), y = ART[1] + 10 + Math.pow(r(), 1.3) * 880, s = r() < .9 ? 1.2 + r() * 1.3 : 2.6 + r() * 1.2;
    if (y > 255 && y < 700 && x > 110 && x < 970) continue;     // keep the type area clean
    stars.moveTo(x + s, y); stars.arc(x, y, s, 0, Math.PI * 2); stars.closePath();
  }
  // one brighter star (four-point) up left
  { const x = 168, y = 636, a = 15, b = 3.4; stars.addPath(polyPath([[x, y - a], [x + b, y - b], [x + a, y], [x + b, y + b], [x, y + a], [x - b, y + b], [x - a, y], [x - b, y - b]])); }
  // stepped night → violet: the night ink simply continues into its first (thickest) band, then thinning
  // night stripes are printed over the violet — no stripe is reprinted over the night itself (no seam)
  const SK0 = 690, SK1 = 900, SKN = 4, cell = (SK1 - SK0) / SKN;
  const skyTop = SK0 + cell * (1 - .5 / SKN) * .95 + 1.2;
  const skyLow = new Path2D();
  skyLow.rect(ART[0], skyTop, ART[2], HZ - skyTop + 4);
  const skySteps = new Path2D();
  for (let i = 1; i < SKN; i++) { const top = SK0 + cell * i, th = cell * (1 - (i + .5) / SKN) * .95 + 1.2; skySteps.rect(ART[0], top, ART[2], th); }
    // ---- ground: far band at the horizon stepping to near at the foot
  // near from the façade's foot down; `far` stripes thinning toward the viewer are printed over its top (stepped, no gradient)
  const groundNear = rectPath(ART[0], HZ, ART[2], ART[1] + ART[3] - HZ);
  const groundSteps = bandSteps(ART[0], ART[2], FAC.base + 16, 1660, 5, 0);
  // ---- the façade: paper (unprinted); shade faces in `far`
  const fac = facadePath();
  const door = archPath(DOOR.x0, DOOR.x1, DOOR.top, DOOR.base);
  const bellOpen = archPath(...BELL_OPEN);
  const shade = new Path2D();
  shade.rect(FAC.x0, FAC.top + 6, 240, 14); shade.rect(FAC.x1 - 240, FAC.top + 6, 240, 14);   // cornice shadow line (side walls)
  shade.rect(FAC.x0 + 50, FAC.top - 40, 20, 46); shade.rect(FAC.x1 - 70, FAC.top - 40, 20, 46);   // pier returns
  shade.rect(FAC.x0, FAC.base - 22, FAC.x1 - FAC.x0, 22);                 // plinth
  // door reveal (wall thickness), a band around the opening on the right/top
  const reveal = { path: archPath(DOOR.x0 - 26, DOOR.x1 + 26, DOOR.top - 26, DOOR.base), knock: archPath(DOOR.x0, DOOR.x1, DOOR.top, DOOR.base) };
  const vigas = new Path2D();
  for (const x of [128, 176, 224, 272, 808, 856, 904, 952]) vigas.rect(x - 9, 976, 18, 16);
  const foot = rectPath(ART[0], FAC.base, ART[2], 16);              // the façade's foot shadow on the ground
  const winShade = new Path2D(); for (const [a, b, t, bs] of WINDOWS) archPath(a - 14, b + 14, t - 14, bs + 10, winShade);
  const winHole = new Path2D(); for (const [a, b, t, bs] of WINDOWS) archPath(a, b, t, bs, winHole);
  // ---- the corridor of sunset bands inside the door (outer → inner)
  const S = [1, .9, .76, .66, .585, .52, .465, .42, .385];
  const rings = [];
  rings.push({ ...ringBetween(S[0], S[1]), ink: 'near' });          // the doorway's own depth, dark
  rings.push({ ...ringBetween(S[1], S[2]), ink: 'rose' });
  // stepped: rose with thinning peach arches (the gradient substitute, as receding doorways)
  for (let i = 2; i < S.length - 1; i++) rings.push({ ...ringBetween(S[i], S[i + 1]), ink: i % 2 ? 'rose' : 'peach' });
  const core = archPath(...arch(S[S.length - 1]));   // the far end: bare paper (the brightest light)
  const road = roadPath();
  const sunR = 64;
  const sun = new Path2D(); sun.moveTo(VP[0] + sunR, VP[1]); sun.arc(VP[0], VP[1], sunR, Math.PI, 0, false); sun.closePath();   // half sun, set on the floor line
  // road centre dashes (near ink), in perspective
  // road centre dashes (near ink), evenly spaced in depth: y = VP + K / z
  const dashes = new Path2D(), K = DOOR.base - VP[1];
  for (let z = 5.2; z > .18; z -= .3) {
    const za = z, zb = Math.max(.05, z - .13), y0 = VP[1] + K / za, y1 = Math.min(H + 30, VP[1] + K / zb);
    if (y0 > H) break;
    const w0 = roadX(y0) * .04, w1 = roadX(y1) * .04;
    dashes.addPath(polyPath([[VP[0] - w0, y0], [VP[0] + w0, y0], [VP[0] + w1, y1], [VP[0] - w1, y1]]));
  }
  return { foot, skySteps, vigas, groundSteps, sky, stars, skyLow, groundNear, fac, door, bellOpen, shade, reveal, winShade, winHole, rings, core, road, sun, dashes };
}

// ---------------- pull schedule (seconds) ----------------
// light to dark, one ink per pull; the accent half a beat after the near ink; the type last.
export const PULLS = {
  rose:   [0.00, 0.50],
  peach:  [0.42, 0.90],
  far:    [0.90, 1.40],
  mid:    [1.40, 1.90],
  near:   [1.90, 2.40],
  sun:    [2.30, 2.70],
  title1: [2.80, 3.00],
  title2: [2.95, 3.20],
  artist: [3.20, 3.36],
  sig:    [3.30, 3.46],
};
export const prog = (t, k) => { const [a, b] = PULLS[k]; return clamp((t - a) / (b - a)); };

const R2 = (seed, amp) => [(hash(seed * 3.1 + 1) - .5) * 2 * amp, (hash(seed * 7.7 + 1.3) - .5) * 2 * amp];
const lum = (h) => { const c = hex2rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
export function pickInk(bgs, cands, need) { bgs = [].concat(bgs); for (const c of cands) if (bgs.every(b => contrast(c, b) >= need)) return c; return cands[0]; }

// registration: one offset per ink (the whole screen slips, not each shape), length clamped to 3 px
const INK_REG = Object.fromEntries(Object.keys(PAL).map((k, i) => { let [x, y] = R2(i * 7 + 3, 2.6); const l = Math.hypot(x, y); if (l > 3) { x *= 3 / l; y *= 3 / l; } if (l < 1.2) { x = 1.4; y = -.8; } return [k, [x, y]]; }));
const BOX = [ART[0] - 40, ART[1] - 40, ART[2] + 80, ART[3] + 80];
const SUNBOX = [VP[0] - 120, VP[1] - 100, 240, 110];
const pullClip = (p, seed) => (p >= 1 ? null : wipeRegion(BOX, 'down', p, seed, 34, 6));
function inverse(p) { const q = new Path2D(); q.rect(-1e4, -1e4, 2e4, 2e4); q.addPath(p); return q; }

// ---------------- type ----------------
// Archivo variable: wdth 62 (extra-condensed) wght 900 for display; wdth ~112 wght 600 for tracked labels.
function setFont(c, weight, size, stretch) { c.font = `${weight} ${size}px ${FONT}`; c.fontStretch = stretch; }   // font first: the shorthand resets fontStretch
export const TYPE = {
  hotel: { y: 410, size: 100 },
  cal: { y: 0, size: 340 },      // y computed from the cap height (just under HOTEL)
  artist: { y: 0, size: 40 },
  sig: { y: 290, size: 27 },
};
const TXT_W = 800;
const HOTEL_TRACK = 34;   // centred on 540: 140 … 940
function fitTracked(c, text, width) {        // letter-spacing so the line fills `width`
  c.letterSpacing = '0px'; const w0 = c.measureText(text).width; const n = [...text].length - 1;
  return Math.max(0, (width - w0) / Math.max(1, n));
}

export const SIG_TEXT = 'PLAK ARKASI · No. 003';

export function makeRenderer(canvas, opts) {
  const ctx = canvas.getContext('2d');
  const T = makeTextures(PAPER, 11);
  const S = buildScene();
  // measure the display lines once (deterministic)
  const M = {};
  {
    const c = ctx; c.save();
    setFont(c, 900, TYPE.cal.size, 'extra-condensed'); c.letterSpacing = '0px';
    let fs = TYPE.cal.size; while (c.measureText('CALIFORNIA').width + 9 * 4 > TXT_W && fs > 80) { fs -= 2; setFont(c, 900, fs, 'extra-condensed'); }
    M.calSize = fs; M.calTrack = fitTracked(c, 'CALIFORNIA', TXT_W);
    M.calCap = c.measureText('CALIFORNIA').actualBoundingBoxAscent;
    TYPE.cal.y = Math.round(TYPE.hotel.y + 26 + M.calCap);
    TYPE.artist.y = TYPE.cal.y + 66;
    setFont(c, 800, TYPE.hotel.size, 'expanded'); c.letterSpacing = HOTEL_TRACK + 'px'; M.hotelW = c.measureText('HOTEL').width - HOTEL_TRACK;
    setFont(c, 600, TYPE.sig.size, 'semi-expanded'); c.letterSpacing = '5px'; M.sigW = c.measureText(SIG_TEXT).width;
    setFont(c, 700, TYPE.artist.size, 'semi-expanded'); c.letterSpacing = '9px'; M.artistW = c.measureText('EAGLES  ·  1976').width;
    setFont(c, 900, 100, 'normal'); M.wNormal = c.measureText('HOTEL CALIFORNIA').width;
    setFont(c, 900, 100, 'extra-condensed'); M.wCond = c.measureText('HOTEL CALIFORNIA').width;
    c.restore();
  }
  const textInk = pickInk([PAL.mid], [PAL.peach, PAPER], 4.5);
  const artistInk = pickInk([PAL.mid], [PAL.rose, PAL.peach, PAPER], 3);

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    paperSheet(ctx, T, 0, 0, W, H, .6);
    ctx.save(); ctx.beginPath(); ctx.rect(...ART); ctx.clip();
    const P = (k) => prog(t, k);
    const L = (part, inkKey, pull, seed, extra = {}) => { const p = P(pull); if (p <= 0) return; ink(ctx, part, { color: PAL[inkKey], reg: INK_REG[inkKey], clip: pullClip(p, seed), sheen: 1, trap: 1, lw: 1.8, ...extra }); };
    // z-order = back to front; time = which pull has printed it (opaque inks: printing later "under" equals a knock-out)
    // façade silhouette is knocked out of the sky and ground: the hotel stays bare paper
    const facCut = inverse(S.fac);
    // sky
    ctx.save(); ctx.clip(facCut, 'evenodd');
    L({ path: S.sky, knock: S.stars }, 'mid', 'mid', 3);
    L({ path: S.skyLow }, 'far', 'far', 5);
    L({ path: S.skySteps }, 'mid', 'mid', 4);
    ctx.save(); ctx.clip(inverse(S.road), 'evenodd');
    L({ path: S.groundNear }, 'near', 'near', 8);
    L({ path: S.groundSteps }, 'far', 'far', 16);
    L({ path: S.foot }, 'near', 'near', 18);
    ctx.restore();
    ctx.restore();
    // bell opening shows the night sky; the bell hangs in it
    L({ path: S.bellOpen }, 'mid', 'mid', 9);
    L({ path: bellPath() }, 'near', 'near', 10);
    // façade shade faces (far) and windows (near)
    L({ path: S.shade }, 'far', 'far', 11);
    L({ path: S.winShade, knock: S.winHole }, 'far', 'far', 12);
    L({ path: S.winHole }, 'near', 'near', 13);
    L({ path: S.vigas }, 'near', 'near', 17);
    L(S.reveal, 'far', 'far', 14);
    // the corridor of sunset arches
    ctx.save(); ctx.clip(inverse(S.road), 'evenodd');
    S.rings.forEach((rg, i) => L(rg, rg.ink, rg.ink === 'near' ? 'near' : rg.ink, 20 + i, { sheen: 1 }));
    ctx.restore();
    // the road dashes (near) — printed with the near pull
    L({ path: S.dashes }, 'near', 'near', 15);
    // the sun at the far end, accent
    { const p = P('sun'); if (p > 0) ink(ctx, { path: S.sun }, { color: PAL.sun, reg: [1.6, -1.2], clip: p < 1 ? wipeRegion(SUNBOX, 'down', p, 40, 16, 4) : null, sheen: 1, trap: 1, lw: 1.8 }); }
    // ---- type ----
    const cx = 540;
    const text = (pull, seed, color, fn, box) => { const p = P(pull); if (p <= 0) return; ink(ctx, { paint: fn }, { color, reg: R2(seed, 1.4), clip: p < 1 ? wipeRegion(box, 'right', p, seed, 30) : null }); };
    text('title1', 51, textInk, (c) => { setFont(c, 800, TYPE.hotel.size, 'expanded'); c.letterSpacing = HOTEL_TRACK + 'px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('HOTEL', cx - M.hotelW / 2, TYPE.hotel.y); }, [100, 300, 880, 120]);
    text('title2', 52, textInk, (c) => { setFont(c, 900, M.calSize, 'extra-condensed'); c.letterSpacing = M.calTrack + 'px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('CALIFORNIA', cx - TXT_W / 2, TYPE.cal.y); }, [100, TYPE.hotel.y, 880, M.calCap + 60]);
    text('artist', 53, artistInk, (c) => { setFont(c, 700, TYPE.artist.size, 'semi-expanded'); c.letterSpacing = '9px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('EAGLES  ·  1976', cx - M.artistW / 2 + 4.5, TYPE.artist.y); }, [100, TYPE.artist.y - 50, 880, 70]);
    if (opts.sig) text('sig', 54, textInk, (c) => { setFont(c, 600, TYPE.sig.size, 'semi-expanded'); c.letterSpacing = '5px'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(SIG_TEXT, cx - M.sigW / 2 + 2.5, TYPE.sig.y); }, [100, 260, 880, 60]);
    ctx.restore();
    // finish: mottle + pinholes over the sheet
    inkFinish(ctx, T, 0, 0, W, H, .6, 1);
    // the squeegee riding the current pull's front
    const active = ['rose', 'peach', 'far', 'mid', 'near'].find(k => { const p = P(k); return p > 0 && p < 1; });
    const ps = P('sun');
    if (ps > 0 && ps < 1) {      // a small hand squeegee for the accent, inside the door
      const y = wipeFront(SUNBOX, 'down', ps, 16);
      squeegee(ctx, [SUNBOX[0], y + 6], [SUNBOX[0] + SUNBOX[2], y + 6], [0, 1], { color: PAL.sun, roll: y / 20, handle: .5, scale: .8, bead: 14, seed: 5 });
    }
    if (active) {
      const y = wipeFront(BOX, 'down', P(active), 34);
      squeegee(ctx, [-30, y + 8], [W + 30, y + 8], [0, 1], { color: PAL[active], roll: y / 30, handle: .35, scale: 1.4, bead: 26, seed: 3 });
    }
  }
  function texts(t) {
    const out = [];
    const add = (id, pull, text, box) => { if (prog(t, pull) > 0) out.push({ id, text, x0: box[0], y0: box[1], x1: box[2], y1: box[3] }); };
    add('hotel', 'title1', 'HOTEL', [540 - M.hotelW / 2, TYPE.hotel.y - 76, 540 + M.hotelW / 2, TYPE.hotel.y + 4]);
    add('california', 'title2', 'CALIFORNIA', [140, TYPE.cal.y - M.calCap, 940, TYPE.cal.y + 4]);
    add('artist', 'artist', 'EAGLES · 1976', [540 - M.artistW / 2, TYPE.artist.y - 28, 540 + M.artistW / 2, TYPE.artist.y + 4]);
    if (opts.sig) add('sig', 'sig', SIG_TEXT, [540 - M.sigW / 2, TYPE.sig.y - 14, 540 + M.sigW / 2, TYPE.sig.y + 14]);
    return out;
  }
  return { render, texts, M };
}
