// hotel.js · the hotel world of "Hotel California" (Şarkıların Hikâyeleri No. 001), silkscreen travel poster, 1080×1920.
// One world, one camera: the approved intro poster is this world seen with the identity camera. The film's first half
// (far light on the highway → the bell → the woman in the doorway) is the same print seen through other cameras.
// Concept (kept from the intro): the travel-poster sunset has moved inside the hotel; outside it is night.
import { paperSheet, ink, wipeRegion, wipeFront, squeegee, polyPath, rectPath, bandSteps, hex2rgb, mulberry, hash, clamp } from './silk.js';

export const W = 1080, H = 1920;
export const PAPER = '#F2E7D1';
// six inks, by role (STYLE.md §3). Paper is the seventh "colour" and the brightest.
export const PAL = {
  mid: '#25214D',     // night sky (deep)
  far: '#54468A',     // lower sky bands, shade faces, far ground
  near: '#15112A',    // ground, windows, bell, door depth, the two text bands (darkest)
  rose: '#DD5266',    // the sunset bands, outer — only inside the hotel
  peach: '#F5BF85',   // the sunset bands, inner — and the printed type
  sun: '#F08A1C',     // accent: the one light (sun / candle flame)
};
export const FONT = 'ArchivoV';

// ---------------- geometry (world = sheet pixels of the poster view) ----------------
export const ART = [40, 40, W - 80, H - 80];            // art area inside a paper border
export const VP = [540, 1272];                          // vanishing point = where the light sits
export const DOOR = { x0: 356, x1: 724, top: 860, base: 1400 };
const HZ = 1272;
const FAC = { x0: 96, x1: 984, top: 940, base: 1400 };
const FARR = 4e4;                                       // "infinitely" wide / deep world rectangles (small-scale cameras)
export const PLAQUE = [392, 811, 296, 44];              // the name board over the door (x, y, w, h)
export const BELL = [540, 750];                         // the bell's pivot

export function archPath(x0, x1, top, base, p = new Path2D()) {
  const r = (x1 - x0) / 2, cx = (x0 + x1) / 2, spring = top + r;
  p.moveTo(x0, base); p.lineTo(x0, spring); p.arc(cx, spring, r, Math.PI, 0); p.lineTo(x1, base); p.closePath();
  return p;
}
// the door arch scaled about a point (s = 1 → the door itself; s → 0 → the far end)
export function archAt(z, s) { return [z[0] - 184 * s, z[0] + 184 * s, z[1] - 412 * s, z[1] + 128 * s]; }
const arch = (s) => archAt(VP, s);
const ringBetween = (s0, s1) => ({ path: archPath(...arch(s0)), knock: archPath(...arch(s1)) });
export function inverse(p) { const q = new Path2D(); q.rect(-FARR, -FARR, 2 * FARR, 2 * FARR); q.addPath(p); return q; }

// road / corridor floor: a cone from the vanishing point to the viewer
const ROAD_HALF = 86, KZ = DOOR.base - VP[1];
const roadX = (y) => ROAD_HALF * (y - VP[1]) / KZ;
const roadPath = (y0 = VP[1], y1 = FARR) => polyPath([[VP[0] - roadX(y0), y0], [VP[0] + roadX(y0), y0], [VP[0] + roadX(y1), y1], [VP[0] - roadX(y1), y1]]);

// the Mission-revival hotel front: wall + curvilinear parapet + bell gable + corner piers
function facadePath() {
  const p = new Path2D(), { x0, x1, top, base } = FAC;
  p.moveTo(x0, base); p.lineTo(x0, top - 40);
  p.lineTo(x0 + 70, top - 40); p.lineTo(x0 + 70, top);
  p.lineTo(250, top);
  p.bezierCurveTo(300, top, 300, top - 64, 352, top - 64);
  p.lineTo(388, top - 64);
  p.bezierCurveTo(420, top - 64, 418, top - 120, 450, top - 120);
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
const BELL_OPEN = [504, 576, 736, 808];
function bellPath() {             // drawn about the pivot BELL, hanging down
  const p = new Path2D(), cx = BELL[0], y = BELL[1] + 6, k = 1.25;
  p.rect(cx - 2.5, y - 6, 5, 8);
  p.moveTo(cx - 8 * k, y); p.bezierCurveTo(cx - 11 * k, y + 5 * k, cx - 11 * k, y + 16 * k, cx - 19 * k, y + 26 * k); p.lineTo(cx + 19 * k, y + 26 * k);
  p.bezierCurveTo(cx + 11 * k, y + 16 * k, cx + 11 * k, y + 5 * k, cx + 8 * k, y); p.closePath();
  p.moveTo(cx + 5, y + 31 * k); p.arc(cx, y + 31 * k, 5, 0, Math.PI * 2); p.closePath();
  return p;
}
// hotel rooms: two storeys of small arched windows on each wing — [x0, x1, top, base, lit]
const ROOMS = [
  [124, 182, 1050, 1134, 0], [236, 294, 1050, 1134, 1], [124, 182, 1170, 1254, 0], [236, 294, 1170, 1254, 0],
  [786, 844, 1050, 1134, 0], [898, 956, 1050, 1134, 0], [786, 844, 1170, 1254, 1], [898, 956, 1170, 1254, 0],
];
// a palm: tapered trunk + drooping fronds, one outline, near ink
function palmPath(x, base, top, lean, r, seed) {
  const p = new Path2D(), tx = x + lean;
  p.moveTo(x - 9, base); p.quadraticCurveTo(x - 4 + lean * .2, (base + top) / 2, tx - 5, top); p.lineTo(tx + 5, top);
  p.quadraticCurveTo(x + 6 + lean * .2, (base + top) / 2, x + 9, base); p.closePath();
  const n = 9;
  for (let i = 0; i < n; i++) {                     // fronds fan from one side to the other; the outer ones droop
    const f = (i + .5) / n, a = -Math.PI * (-.08 + 1.16 * f) + (hash(seed + i) - .5) * .14, L = r * (.8 + .3 * hash(seed * 3 + i));
    const side = Math.abs(Math.cos(a)), ex = tx + Math.cos(a) * L, ey = top + Math.sin(a) * L * .7 + L * .55 * side * side;
    const mx = tx + Math.cos(a) * L * .6, my = top + Math.sin(a) * L * .95;
    p.moveTo(tx, top - 6); p.quadraticCurveTo(mx, my - 16, ex, ey); p.quadraticCurveTo(mx, my + 16, tx, top + 8); p.closePath();
  }
  p.moveTo(tx + 9, top); p.arc(tx, top, 9, 0, Math.PI * 2); p.closePath();
  return p;
}
// the woman in the doorway (near-ink silhouette) and her candle; she stands on the light
export const CANDLE = [633, 1146];                      // the flame's base
function womanParts() {            // separate outlines, each filled on its own: overlapping sub-paths of one path would punch holes
  const cx = 540, head = new Path2D(), hair = new Path2D(), body = new Path2D();
  head.arc(cx, 1104, 23, 0, Math.PI * 2);
  hair.moveTo(cx - 25, 1098); hair.bezierCurveTo(cx - 36, 1140, cx - 38, 1172, cx - 31, 1200); hair.lineTo(cx + 24, 1184);
  hair.bezierCurveTo(cx + 36, 1160, cx + 31, 1120, cx + 25, 1098); hair.closePath();
  body.moveTo(cx - 34, 1146); body.lineTo(cx + 34, 1146); body.lineTo(cx + 24, 1226);
  body.bezierCurveTo(cx + 44, 1290, cx + 62, 1350, cx + 72, 1400); body.lineTo(cx - 72, 1400);
  body.bezierCurveTo(cx - 62, 1350, cx - 44, 1290, cx - 24, 1226); body.closePath();
  const arm = polyPath([[cx + 26, 1146], [cx + 38, 1150], [cx + 74, 1204], [cx + 98, 1186], [cx + 104, 1198], [cx + 72, 1226], [cx + 22, 1178]]);
  return [head, hair, body, arm];
}
function flamePath(x, y, h, k = 0) {                     // a teardrop; k = 0, 1, 2 lean variants (flicker on twos)
  const p = new Path2D(), lx = [0, .22, -.2][k % 3] * h, w = h * .36;
  p.moveTo(x, y); p.bezierCurveTo(x - w, y - h * .18, x - w * .8 + lx * .3, y - h * .62, x + lx, y - h);
  p.bezierCurveTo(x + w * .8 + lx * .3, y - h * .62, x + w, y - h * .18, x, y); p.closePath();
  return p;
}
export { flamePath };

export function buildHotel() {
  const mkStars = (seed, n, keep) => {
    const r = mulberry(seed), stars = new Path2D();
    for (let k = 0; k < n; k++) {
      const x = ART[0] + 10 + r() * (ART[2] - 20), y = ART[1] + 10 + Math.pow(r(), 1.3) * 880, s = r() < .9 ? 1.2 + r() * 1.3 : 2.6 + r() * 1.2;
      if (!keep(x, y)) continue;
      stars.moveTo(x + s, y); stars.arc(x, y, s, 0, Math.PI * 2); stars.closePath();
    }
    return stars;
  };
  const big = (x, y, a = 15, b = 3.4) => polyPath([[x, y - a], [x + b, y - b], [x + a, y], [x + b, y + b], [x, y + a], [x - b, y + b], [x - a, y], [x - b, y - b]]);
  // poster sky: the type area is kept clean; journey sky: stars everywhere (no title there)
  const starsPoster = mkStars(31, 120, (x, y) => !(y > 240 && y < 700 && x > 110 && x < 970));
  starsPoster.addPath(big(168, 636));
  const starsOpen = mkStars(31, 120, () => true);   // 2026-11-17: no header strip any more (was: none in y 240–330)
  starsOpen.addPath(big(168, 636)); starsOpen.addPath(big(872, 468, 11, 2.6));
  const skyRect = rectPath(ART[0], ART[1], ART[2], ART[3]);
  // stepped night → violet (the gradient substitute); world-space, infinitely wide
  const SK0 = 690, SK1 = 900, SKN = 4, cell = (SK1 - SK0) / SKN;
  const skyTop = SK0 + cell * (1 - .5 / SKN) * .95 + 1.2;
  const skyLow = rectPath(-FARR, skyTop, 2 * FARR, HZ - skyTop + 4);
  const skySteps = new Path2D();
  for (let i = 1; i < SKN; i++) { const top = SK0 + cell * i, th = cell * (1 - (i + .5) / SKN) * .95 + 1.2; skySteps.rect(-FARR, top, 2 * FARR, th); }
  const groundNear = rectPath(-FARR, HZ, 2 * FARR, FARR);
  const groundSteps = bandSteps(-FARR, 2 * FARR, FAC.base + 16, 1660, 5, 0);
  const fac = facadePath();
  const bellOpen = archPath(...BELL_OPEN);
  const beam = rectPath(BELL_OPEN[0] - 4, BELL[1] - 4, BELL_OPEN[1] - BELL_OPEN[0] + 8, 4);
  const shade = new Path2D();
  shade.rect(FAC.x0, FAC.top + 6, 240, 14); shade.rect(FAC.x1 - 240, FAC.top + 6, 240, 14);
  shade.rect(FAC.x0 + 50, FAC.top - 40, 20, 46); shade.rect(FAC.x1 - 70, FAC.top - 40, 20, 46);
  shade.rect(FAC.x0, FAC.base - 22, FAC.x1 - FAC.x0, 22);
  const reveal = { path: archPath(DOOR.x0 - 26, DOOR.x1 + 26, DOOR.top - 26, DOOR.base), knock: archPath(DOOR.x0, DOOR.x1, DOOR.top, DOOR.base) };
  const foot = rectPath(-FARR, FAC.base, 2 * FARR, 16);
  const winShade = new Path2D(), winDark = new Path2D(), winLit = new Path2D(), sills = new Path2D(), wins = [];
  for (const [a, b, t, bs, lit] of ROOMS) {
    archPath(a - 9, b + 9, t - 9, bs + 4, winShade); archPath(a, b, t, bs, lit ? winLit : winDark); wins.push(archPath(a, b, t, bs));
    sills.rect(a - 15, bs + 4, b - a + 30, 7);
  }
  const palms = [palmPath(70, 1400, 800, 6, 104, 3), palmPath(1010, 1400, 748, -8, 112, 7)];
  const plaque = rectPath(...PLAQUE);
  const S = [1, .9, .76, .66, .585, .52, .465, .42, .385];
  const rings = [{ ...ringBetween(S[0], S[1]), ink: 'near' }, { ...ringBetween(S[1], S[2]), ink: 'rose' }];
  for (let i = 2; i < S.length - 1; i++) rings.push({ ...ringBetween(S[i], S[i + 1]), ink: i % 2 ? 'rose' : 'peach' });
  const road = roadPath();
  return { starsPoster, starsOpen, skyRect, skyLow, skySteps, groundNear, groundSteps, fac, bellOpen, beam, bell: bellPath(), shade, reveal, foot, winShade, winDark, winLit, sills, wins, palms, plaque, rings, road, woman: womanParts() };
}

const lum = (h) => { const c = hex2rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
export function pickInk(bgs, cands, need) { bgs = [].concat(bgs); for (const c of cands) if (bgs.every(b => contrast(c, b) >= need)) return c; return cands[cands.length - 1]; }

// registration: one offset per ink (the whole screen slips, not each shape), 1.2–3 px
const R2 = (seed, amp) => [(hash(seed * 3.1 + 1) - .5) * 2 * amp, (hash(seed * 7.7 + 1.3) - .5) * 2 * amp];
export const INK_REG = Object.fromEntries(Object.keys(PAL).map((k, i) => { let [x, y] = R2(i * 7 + 3, 2.6); const l = Math.hypot(x, y); if (l > 3) { x *= 3 / l; y *= 3 / l; } if (l < 1.2) { x = 1.4; y = -.8; } return [k, [x, y]]; }));

// bare paper inside a shape (a knock-out): the brightest "ink" on the sheet
export function paperFill(ctx, T, path, rule = 'nonzero') {
  ctx.save(); ctx.clip(path, rule); const m = ctx.getTransform(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  paperSheet(ctx, T, 0, 0, W, H, .6); ctx.setTransform(m); ctx.restore();
}
export function setFont(c, weight, size, stretch) { c.font = `${weight} ${size}px ${FONT}`; c.fontStretch = stretch; }   // font first: the shorthand resets fontStretch

// ---------------- type on the poster ----------------
export const TYPE = { hotel: { y: 410, size: 100 }, cal: { y: 0, size: 340 }, artist: { y: 0, size: 40 } };
const TXT_W = 800, HOTEL_TRACK = 34;
export function measureType(c) {
  const M = {}; c.save();
  setFont(c, 900, TYPE.cal.size, 'extra-condensed'); c.letterSpacing = '0px';
  let fs = TYPE.cal.size; while (c.measureText('CALIFORNIA').width + 9 * 4 > TXT_W && fs > 80) { fs -= 2; setFont(c, 900, fs, 'extra-condensed'); }
  M.calSize = fs; M.calTrack = Math.max(0, (TXT_W - c.measureText('CALIFORNIA').width) / 9);
  M.calCap = c.measureText('CALIFORNIA').actualBoundingBoxAscent;
  TYPE.cal.y = Math.round(TYPE.hotel.y + 26 + M.calCap); TYPE.artist.y = TYPE.cal.y + 66;
  setFont(c, 800, TYPE.hotel.size, 'expanded'); c.letterSpacing = HOTEL_TRACK + 'px'; M.hotelW = c.measureText('HOTEL').width - HOTEL_TRACK;
  setFont(c, 700, TYPE.artist.size, 'semi-expanded'); c.letterSpacing = '9px'; M.artistW = c.measureText('EAGLES  ·  1976').width - 9;
  setFont(c, 900, 100, 'normal'); M.wNormal = c.measureText('HOTEL CALIFORNIA').width;
  setFont(c, 900, 100, 'extra-condensed'); M.wCond = c.measureText('HOTEL CALIFORNIA').width;
  c.restore(); return M;
}

// ---------------- the print ----------------
// o = { cam:{fx,fy,cx,cy,s}, stars:'poster'|'open', who:'sun'|'woman', sunK (pulse 0..1), dash (phase 0..1), bell (rad), ringsN (bell arcs 0..3),
//       flame (frame), plaque:{ text, color, p, old:{text,color} }, type:{ M, p:[hotel, california, artist], texts:{hotel, california, artist} },
//       v8: view:{k,x,y} (a screen-space push/drift over the whole print, type included), lit:[8 × bool] (which rooms are lit),
//       ringInk:{peach:'far',…} (re-inks the sunset arches), sunDrop 0..1 (the sun sinks below the horizon), who:'none' }
export function drawHotel(ctx, T, S, o) {
  const cam = o.cam, s = cam.s;
  const V = o.view || { k: 1, x: 0, y: 0 };
  const camT = () => ctx.setTransform(s * V.k, 0, 0, s * V.k, V.k * (cam.cx - cam.fx * s) + V.x, V.k * (cam.cy - cam.fy * s) + V.y);
  const scrT = () => ctx.setTransform(V.k, 0, 0, V.k, V.x, V.y);
  const L = (part, inkKey, extra = {}) => { const r = INK_REG[inkKey] || [1.4, -.8]; ink(ctx, part, { color: PAL[inkKey], reg: [r[0] / s, r[1] / s], sheen: 1, trap: 1, lw: 1.8 / s, trapOff: [2.2 / s, -1.6 / s], ...extra }); };
  ctx.save(); scrT();
  paperSheet(ctx, T, ART[0], ART[1], ART[2], ART[3], .6);
  // the façade stays bare paper (knocked out of sky and ground); the road is bare paper too
  ctx.save(); camT(); ctx.clip(inverse(S.fac), 'evenodd'); ctx.clip(inverse(S.road), 'evenodd');
  scrT(); ink(ctx, { path: S.skyRect, knock: o.stars === 'open' ? S.starsOpen : S.starsPoster }, { color: PAL.mid, reg: INK_REG.mid, sheen: 1, trap: 1, lw: 1.8 });
  camT();
  L({ path: S.skyLow }, 'far'); L({ path: S.skySteps }, 'mid');
  L({ path: S.groundNear }, 'near'); L({ path: S.groundSteps }, 'far'); L({ path: S.foot }, 'near');
  for (const p of S.palms) L({ path: p }, 'near');
  ctx.restore();
  camT();
  // bell opening shows the night; the bell swings in it
  L({ path: S.bellOpen }, 'mid'); L({ path: S.beam }, 'near');
  ctx.save(); ctx.translate(BELL[0], BELL[1]); ctx.rotate(o.bell || 0); ctx.translate(-BELL[0], -BELL[1]); L({ path: S.bell }, 'peach'); ctx.restore();
  if (o.ringsN) {                         // the bell's sound: paper arcs knocked out of the night, one more per step
    ctx.save(); ctx.clip(inverse(S.fac), 'evenodd');
    for (let j = 0; j < o.ringsN; j++) for (const sd of [-1, 1]) {
      const r0 = 108 + j * 26, r1 = r0 + 7, a = .5 - j * .04, c0 = sd > 0 ? -a : Math.PI - a, c1 = sd > 0 ? a : Math.PI + a, p = new Path2D();
      p.arc(BELL[0], BELL[1] + 22, r1, c0, c1); p.arc(BELL[0], BELL[1] + 22, r0, c1, c0, true); p.closePath(); paperFill(ctx, T, p);
    }
    ctx.restore();
  }
  // shade faces, the hotel's rooms (two lit), the door reveal
  L({ path: S.shade }, 'far');
  L({ path: S.winShade }, 'far'); L({ path: S.sills }, 'far');
  if (o.lit) { const on = new Path2D(), off = new Path2D(); S.wins.forEach((w, i) => (o.lit[i] ? on : off).addPath(w)); L({ path: off }, 'near'); L({ path: on }, 'peach'); }
  else { L({ path: S.winDark }, 'near'); L({ path: S.winLit }, 'peach'); }
  L(S.reveal, 'far');
  // the corridor of sunset arches
  ctx.save(); ctx.clip(inverse(S.road), 'evenodd');
  for (const rg of S.rings) L(rg, (o.ringInk && o.ringInk[rg.ink]) || rg.ink);
  ctx.restore();
  // road dashes, flowing toward the viewer (one dash period per beat)
  {
    const dashes = new Path2D(), ph = ((o.dash || 0) % 1 + 1) % 1;
    for (let k = -1; k < 40; k++) {
      const za = 5.5 - .3 * (k + ph), zb = Math.max(.012, za - .13); if (za <= .02) break; if (za > 5.3) continue;
      const y0 = VP[1] + KZ / za, y1 = VP[1] + KZ / zb, w0 = roadX(y0) * .04, w1 = roadX(y1) * .04;
      dashes.addPath(polyPath([[VP[0] - w0, y0], [VP[0] + w0, y0], [VP[0] + w1, y1], [VP[0] - w1, y1]]));
    }
    L({ path: dashes }, 'near');
  }
  // the one light: the sun at the far end — or, close up, the candle in her hand
  const wp = o.who === 'woman' ? (o.womanP ?? 1) : 0, DB = [DOOR.x0 - 10, DOOR.top - 10, DOOR.x1 - DOOR.x0 + 20, DOOR.base - DOOR.top + 20];
  const wReg = wp > 0 && wp < 1 ? wipeRegion(DB, 'down', wp, 77, 18, 4) : null;
  const acc = { color: PAL.sun, reg: [1.6 / s, -1.2 / s], sheen: 1, trap: 1, lw: 1.8 / s, trapOff: [2.2 / s, -1.6 / s] };
  if (wp < 1 && o.who !== 'none') {
    ctx.save(); if (wReg) ctx.clip(inverse(wReg), 'evenodd');
    if (o.sunDrop) { const hz = new Path2D(); hz.rect(VP[0] - 400, VP[1] - 600, 800, 600); ctx.clip(hz); }
    const r = 64 * (1 + .1 * (o.sunK || 0)), sy = VP[1] + 1.15 * r * (o.sunDrop || 0), sun = new Path2D(); sun.moveTo(VP[0] + r, sy); sun.arc(VP[0], sy, r, Math.PI, 0, false); sun.closePath();
    ink(ctx, { path: sun }, acc); ctx.restore();
  }
  if (wp > 0) {
    ctx.save(); if (wReg) ctx.clip(wReg);
    const halo = new Path2D(); halo.arc(CANDLE[0], CANDLE[1] - 16, 30 + 9 * (o.sunK || 0), 0, Math.PI * 2); paperFill(ctx, T, halo);
    for (const q of S.woman) ink(ctx, { path: q }, { color: PAL.near, reg: [INK_REG.near[0] / s, INK_REG.near[1] / s] });
    L({ path: rectPath(CANDLE[0] - 5, CANDLE[1], 10, 44) }, 'peach');
    ink(ctx, { path: flamePath(CANDLE[0], CANDLE[1] + 1, 34, o.flame || 0) }, acc);
    ctx.restore();
  }
  // the name board over the door
  {
    const pq = o.plaque || {}, [px, py, pw, ph] = PLAQUE;
    L({ path: S.plaque }, 'near');
    const word = (text, color, clip) => { if (!text) return; ink(ctx, { paint: (c) => { setFont(c, 700, 27, 'semi-condensed'); c.letterSpacing = '2.2px'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(text, px + pw / 2 + 1.1, py + ph - 12.5); } }, { color, reg: [.8 / s, -.5 / s], clip }); };
    if (pq.p != null && pq.p < 1) {
      const box = [px - 6, py - 6, pw + 12, ph + 12], reg = wipeRegion(box, 'right', pq.p, 61, 12, 3);
      if (pq.old) { ctx.save(); ctx.clip(inverse(reg), 'evenodd'); word(pq.old.text, pq.old.color); ctx.restore(); }
      ctx.save(); ctx.clip(reg); L({ path: S.plaque }, 'near'); word(pq.text, pq.color); ctx.restore();
      if (pq.p > 0) { const x = wipeFront(box, 'right', pq.p, 12); squeegee(ctx, [x + 3, py - 12], [x + 3, py + ph + 12], [1, 0], { color: pq.color, roll: x / 12, handle: .5, scale: .42, bead: 9, seed: 9 }); }
    } else word(pq.text, pq.color);
  }
  // ---- type (poster view only): printed into the sky ----
  scrT();
  if (o.type && o.typeClip) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(...o.typeClip); ctx.clip(); scrT(); }   // the title is clipped to typeClip (the art area) as the push carries it out of the frame
  if (o.type) {
    const { M, p, texts } = o.type, cx = 540;
    const text = (pp, seed, color, fn, box) => { if (pp <= 0) return; ink(ctx, { paint: fn }, { color, reg: R2(seed, 1.4), clip: pp < 1 ? wipeRegion(box, 'right', pp, seed, 30) : null }); };
    text(p[0], 51, PAL.peach, (c) => { setFont(c, 800, TYPE.hotel.size, 'expanded'); c.letterSpacing = HOTEL_TRACK + 'px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(texts.hotel, cx - M.hotelW / 2, TYPE.hotel.y); }, [100, 320, 880, 100]);
    // the big word can slip out of register (o.type.slip, px): a rose ghost stays where it was printed, the peach pull lands beside it
    const sl = o.type.slip || [0, 0], cal = (dx, dy) => (c) => { setFont(c, 900, M.calSize, 'extra-condensed'); c.letterSpacing = M.calTrack + 'px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(texts.california, cx - TXT_W / 2 + dx, TYPE.cal.y + dy); };
    if (sl[0] || sl[1]) text(p[1], 52, PAL.rose, cal(0, 0), [100, TYPE.hotel.y, 880, M.calCap + 60]);
    text(p[1], 52, PAL.peach, cal(sl[0], sl[1]), [100, TYPE.hotel.y, 880, M.calCap + 60]);
    // artist · year in bare-paper colour (12.2:1 on the night ink; the rose it used to be was 3.9:1). Rose survives as two short rules.
    text(p[2], 53, PAPER, (c) => { setFont(c, 700, TYPE.artist.size, 'semi-expanded'); c.letterSpacing = '9px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(texts.artist.replace(/ · /, '  ·  '), cx - M.artistW / 2, TYPE.artist.y); }, [100, TYPE.artist.y - 50, 880, 70]);
    if (p[2] > 0) { const yy = TYPE.artist.y - 17, x0 = cx - M.artistW / 2 - 28, x1 = cx + M.artistW / 2 + 28, r = new Path2D(); r.rect(140, yy, x0 - 140, 6); r.rect(x1, yy, 940 - x1, 6); ink(ctx, { path: r }, { color: PAL.rose, reg: INK_REG.rose, clip: p[2] < 1 ? wipeRegion([100, TYPE.artist.y - 50, 880, 70], 'right', p[2], 53, 30) : null, sheen: 1, lw: 1.2 }); }
  }
  ctx.restore();
}
// world → screen for a camera (used for TEXTS boxes and the shimmer rings)
export const toScreen = (cam, x, y) => [cam.cx + (x - cam.fx) * cam.s, cam.cy + (y - cam.fy) * cam.s];
export const typeBoxes = (M) => ({
  hotel: [540 - M.hotelW / 2, TYPE.hotel.y - 76, 540 + M.hotelW / 2, TYPE.hotel.y + 4],
  california: [140, TYPE.cal.y - M.calCap, 940, TYPE.cal.y + 4],
  artist: [540 - M.artistW / 2, TYPE.artist.y - 30, 540 + M.artistW / 2, TYPE.artist.y + 4],
});
