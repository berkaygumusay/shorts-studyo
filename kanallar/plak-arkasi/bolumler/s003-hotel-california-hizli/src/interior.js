// interior.js · inside the hotel: the endless corridor (the poster's stepped sunset bands, entered), the mirrored room, the runner.
// Same inks, same arch as the door of the poster: every interior shape is the door arch scaled about one point.
import { paperSheet, ink, wipeRegion, wipeFront, squeegee, polyPath, rectPath, hash, clamp } from './silk.js';
import { W, H, PAL, ART, archPath, archAt, inverse, paperFill, flamePath, INK_REG } from './hotel.js';

const FARR = 4e4;
const Lk = (ctx, part, inkKey, extra = {}) => ink(ctx, part, { color: PAL[inkKey], reg: INK_REG[inkKey] || [1.4, -.8], sheen: 1, trap: 1, lw: 1.8, ...extra });

// ---------- the corridor ----------
// An endless zoom: arches at scales R^(i-u)·k about Z. u advances by whole arches (the picture repeats: you walk, nothing gets closer);
// k is a true zoom (everything grows) used only for the last push.
// o = { Z, u, k, seq:[ink…], candles, flame, core:'sun'|'none', sunK, inkOf?(i) → ink key | 'paper' (hızlı pilot: the s5c passage, ink by arch) }
export const RATIO = .74;
export function drawCorridor(ctx, T, o) {
  const Z = o.Z, k = o.k || 1, seq = o.seq, R = RATIO;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  paperSheet(ctx, T, ART[0], ART[1], ART[2], ART[3], .6);
  Lk(ctx, { path: rectPath(...ART) }, 'near');
  // floor: the paper road continues inside (a cone from Z)
  const rx = (y) => 86 * (y - Z[1]) / 128;
  const floor = polyPath([[Z[0], Z[1]], [Z[0] + rx(FARR), FARR], [Z[0] - rx(FARR), FARR]]);
  const iMax = Math.floor(o.u + Math.log(.2 / k) / Math.log(R)) + 1, iMin = Math.ceil(o.u + Math.log(9 / k) / Math.log(R)) - 1;
  ctx.save(); ctx.clip(inverse(floor), 'evenodd');
  for (let i = iMin; i <= iMax; i++) {
    const s0 = Math.pow(R, i - o.u) * k, s1 = s0 * R, sp = s0 * .93;
    Lk(ctx, { path: archPath(...archAt(Z, s0)), knock: archPath(...archAt(Z, sp)) }, 'near');                 // the arch's own depth
    const key = o.inkOf ? o.inkOf(i) : seq[((i % seq.length) + seq.length) % seq.length], ring = { path: archPath(...archAt(Z, sp)), knock: archPath(...archAt(Z, s1)) };
    if (key === 'paper') paperFill(ctx, T, (() => { const q = new Path2D(); q.addPath(ring.path); q.addPath(ring.knock); return q; })(), 'evenodd');   // hızlı pilot (s5c): bare paper = the lightest step
    else Lk(ctx, ring, key);
  }
  ctx.restore();
  paperFill(ctx, T, floor);
  if (o.candles) for (let i = iMin; i <= iMax; i++) {                // a candle on every pier
    const s0 = Math.pow(R, i - o.u) * k; if (s0 < .5 || s0 > 5.5) continue;
    for (const sd of [-1, 1]) {
      const x = Z[0] + sd * 184 * s0 * .965, y = Z[1] - 70 * s0, u = s0;
      const halo = new Path2D(); halo.arc(x, y - 30 * u, 15 * u, 0, Math.PI * 2); paperFill(ctx, T, halo);
      Lk(ctx, { path: rectPath(x - 7 * u, y, 14 * u, 3.5 * u) }, 'near', { lw: 1.2 });
      Lk(ctx, { path: rectPath(x - 2.6 * u, y - 20 * u, 5.2 * u, 20 * u) }, 'peach', { lw: 1.2 });
      ink(ctx, { path: flamePath(x, y - 19.5 * u, 19 * u, (o.flame || 0) + i + (sd > 0 ? 1 : 0)) }, { color: PAL.sun, reg: [1.2, -.9], sheen: 1, lw: 1.2 });
    }
  }
  {                                                                 // the sheet's foot (under the narration band): dark, stepped
    const y0 = 1486; ctx.save(); ctx.beginPath(); ctx.rect(ART[0], y0, ART[2], ART[1] + ART[3] - y0); ctx.clip();
    Lk(ctx, { path: rectPath(ART[0], y0, ART[2], 500) }, 'near');
    const st = new Path2D(); [[1510, 26], [1556, 17], [1594, 10], [1626, 5]].forEach(([y, h]) => st.rect(ART[0], y, ART[2], h)); Lk(ctx, { path: st }, 'far');
    paperFill(ctx, T, polyPath([[Z[0] - 22, y0], [Z[0] + 22, y0], [Z[0] + 34, FARR / 50 + y0], [Z[0] - 34, FARR / 50 + y0]]));
    ctx.restore();
  }
  if (o.core === 'sun') {                                            // the far end: bare paper and the light, never any nearer
    const sc = .36; paperFill(ctx, T, archPath(...archAt(Z, sc)));
    const r = 64 * sc * 1.25 * (1 + .12 * (o.sunK || 0)), sun = new Path2D(); sun.moveTo(Z[0] + r, Z[1]); sun.arc(Z[0], Z[1], r, Math.PI, 0, false); sun.closePath();
    ink(ctx, { path: sun }, { color: PAL.sun, reg: [1.6, -1.2], sheen: 1, trap: 1, lw: 1.6 });
  }
  ctx.restore();
}

// ---------- the runner (back view), near ink ----------
// pose: 0 / 1 = the two running strides, 2 = standing still, 3 / 4 = the two walking steps. (x, y) = the point between the feet; h = height.
// hızlı pilot: o = { T, rim } draws a bare-paper rim (rim px) under the silhouette first (a cut-paper edge), so he reads on the dark print (s5c, s6a)
export function drawRunner(ctx, x, y, h, pose, bob = 0, o = null) {
  const walk = pose >= 3, u = h / 330, parts = [], m = pose === 1 || pose === 4 ? -1 : 1, yy = y - bob * (walk ? 5 : 12) * u, lean = pose === 2 ? 0 : (walk ? 2 : 5) * m;
  const P = (a, b) => [x + (a * m + lean * b / 330) * u, yy - b * u];
  const limb = (pts, w0, w1) => {                  // a tapered thick polyline: quads + round joints, each its own outline
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
      const wa = (w0 + (w1 - w0) * i / (pts.length - 1)) * u / 2, wb = (w0 + (w1 - w0) * (i + 1) / (pts.length - 1)) * u / 2, nx = -dy / l, ny = dx / l;
      parts.push(polyPath([[x0 + nx * wa, y0 + ny * wa], [x1 + nx * wb, y1 + ny * wb], [x1 - nx * wb, y1 - ny * wb], [x0 - nx * wa, y0 - ny * wa]]));
      const j = new Path2D(); j.arc(x1, y1, wb, 0, Math.PI * 2); parts.push(j);
      if (!i) { const j0 = new Path2D(); j0.arc(x0, y0, wa, 0, Math.PI * 2); parts.push(j0); }
    }
  };
  const hd = P(0, 304), head = new Path2D(); head.arc(hd[0], hd[1], 25 * u, 0, Math.PI * 2); parts.push(head);
  parts.push(polyPath([P(-50, 268), P(50, 268), P(34, 150), P(-34, 150)]));                   // torso: wide shoulders, narrow hips
  parts.push(polyPath([P(-11, 284), P(11, 284), P(13, 262), P(-13, 262)]));                   // neck
  if (pose === 2) {
    limb([P(-46, 258), P(-56, 196), P(-52, 132)], 24, 18); limb([P(46, 258), P(56, 196), P(52, 132)], 24, 18);
    limb([P(-18, 158), P(-20, 82), P(-21, 8)], 32, 22); limb([P(18, 158), P(20, 82), P(21, 8)], 32, 22);
  } else if (walk) {                                                                             // tired, arms hanging, a short step
    limb([P(-46, 258), P(-58, 198), P(-50, 138)], 24, 18); limb([P(46, 258), P(54, 196), P(60, 140)], 24, 18);
    limb([P(-18, 158), P(-22, 82), P(-24, 8)], 32, 22); limb([P(18, 158), P(24, 92), P(22, 30)], 32, 24);
  } else {
    limb([P(-46, 258), P(-84, 214), P(-66, 158)], 24, 18);                                     // one arm swung back and out
    limb([P(46, 258), P(78, 226), P(54, 276)], 24, 18);                                        // the other pumped up
    limb([P(-18, 158), P(-30, 84), P(-36, 8)], 32, 22);                                        // the planted leg, pushing off
    limb([P(18, 158), P(44, 100), P(32, 62)], 34, 30);                                         // the lifted leg: heel toward us
    parts.push(polyPath([P(12, 78), P(52, 78), P(48, 34), P(16, 34)]));                        // its sole
  }
  if (o && o.rim > 0) { const u2 = new Path2D(); for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, m = new DOMMatrix([1, 0, 0, 1, Math.cos(a) * o.rim, Math.sin(a) * o.rim]); for (const q of parts) u2.addPath(q, m); } paperFill(ctx, o.T, u2); }
  for (const q of parts) ink(ctx, { path: q }, { color: PAL.near, reg: INK_REG.near });
}

// ---------- the mirrored room: pink champagne on ice, mirrors on the ceiling ----------
// World: x 40…1040, y 0 (the ceiling line) … 980 (the foot). The ceiling is the same screen printed again, flipped.
// fill 0..1 = the champagne in the glass; bub = bubble phase (steps).
const GL = { x: 716, rim: 300, w: 78, bowl: 570, stem: 706, foot: 86 };
function glassPath() {
  const p = new Path2D(), g = GL;
  p.moveTo(g.x - g.w, g.rim); p.lineTo(g.x + g.w, g.rim);
  p.bezierCurveTo(g.x + g.w + 6, g.rim + 150, g.x + 40, g.bowl - 20, g.x + 9, g.bowl);
  p.lineTo(g.x + 7, g.stem - 14); p.lineTo(g.x + g.foot, g.stem); p.lineTo(g.x - g.foot, g.stem); p.lineTo(g.x - 7, g.stem - 14); p.lineTo(g.x - 9, g.bowl);
  p.bezierCurveTo(g.x - 40, g.bowl - 20, g.x - g.w - 6, g.rim + 150, g.x - g.w, g.rim); p.closePath();
  return p;
}
function bowlPath(inset) {
  const p = new Path2D(), g = GL, w = g.w - inset;
  p.moveTo(g.x - w, g.rim + inset); p.lineTo(g.x + w, g.rim + inset);
  p.bezierCurveTo(g.x + w + 4, g.rim + 150, g.x + 34, g.bowl - 30, g.x + 6, g.bowl - 16);
  p.lineTo(g.x - 6, g.bowl - 16);
  p.bezierCurveTo(g.x - 34, g.bowl - 30, g.x - w - 4, g.rim + 150, g.x - w, g.rim + inset); p.closePath();
  return p;
}
function roomParts() {
  const bucket = polyPath([[262, 468], [548, 468], [512, 722], [298, 722]]);
  const bucketShade = polyPath([[470, 468], [548, 468], [512, 722], [452, 722]]);
  const rim = rectPath(250, 452, 310, 22);
  const cubes = new Path2D();
  for (const [x, y, s, a] of [[300, 428, 46, .3], [352, 414, 52, -.2], [498, 426, 48, .5], [452, 436, 40, -.4]]) {
    const c = Math.cos(a), n = Math.sin(a), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + (u * c - v * n) * s / 2, y + (u * n + v * c) * s / 2]);
    cubes.addPath(polyPath(q));
  }
  // the bottle, leaning out of the ice (rose glass: pink champagne), a peach foil
  const B = (pts) => { const a = .3, c = Math.cos(a), n = Math.sin(a), ox = 410, oy = 560; return polyPath(pts.map(([u, v]) => [ox + u * c - v * n, oy + u * n + v * c])); };
  const bottle = B([[-46, 60], [46, 60], [46, -150], [36, -196], [17, -236], [17, -330], [-17, -330], [-17, -236], [-36, -196], [-46, -150]]);
  const foil = B([[-21, -262], [21, -262], [21, -352], [-21, -352]]);
  const label = B([[-46, -40], [46, -40], [46, -128], [-46, -128]]);
  const arches = [[66, 312, 300, 722], [778, 1024, 262, 722]];
  return { bucket, bucketShade, rim, cubes, bottle, foil, label, arches, glass: glassPath(), bowl: bowlPath(9) };
}
let RP = null;
// the still life itself (world units): bottle in the ice bucket, the glass; fill 0..1 = the champagne, bub = bubble phase
function drawStill(ctx, T, o, L) {
  RP ??= roomParts(); const P = RP;
  ctx.save(); ctx.clip(inverse(P.bucket), 'evenodd'); L({ path: P.bottle }, 'rose'); paperFill(ctx, T, P.label); L({ path: P.foil }, 'peach'); ctx.restore();
  paperFill(ctx, T, P.cubes);
  paperFill(ctx, T, P.bucket); L({ path: P.bucketShade }, 'far');
  paperFill(ctx, T, P.rim);
  paperFill(ctx, T, P.glass);                                  // the glass: bare paper; the champagne: one rose pull rising inside it
  if (o.fill > 0) {
    const g = GL, top = g.bowl - 16 - (g.bowl - 16 - g.rim - 34) * o.fill;
    ctx.save(); ctx.clip(P.bowl);
    const bub = new Path2D(), n = 9;
    for (let i = 0; i < n; i++) {
      const hx = hash(i * 3.3 + 1), ph = ((o.bub || 0) * (.35 + .25 * hash(i + 9)) + hash(i * 7.1)) % 1;
      const y = g.bowl - 30 - ph * (g.bowl - 30 - top - 10), x = g.x + (hx - .5) * 90 * (.35 + .65 * ph), r = 3.5 + 3.5 * hash(i * 1.7);
      if (y > top + 8) { bub.moveTo(x + r, y); bub.arc(x, y, r, 0, Math.PI * 2); bub.closePath(); }
    }
    L({ path: rectPath(g.x - 120, top, 240, 400), knock: bub }, 'rose');
    ctx.restore();
  }
}
// One fixed composition (v5): the table below, uncropped — ice bucket, bottle, glass — and above it the ceiling mirror as a framed
// horizontal strip that shows the same table upside down. The mirror is there from the first frame; its reflection is a second pull
// of the same screen, flipped, that arrives one beat later (o.refl = its progress 0..1): first the thing, then its reflection.
const TABLE_Y = 1262, SL = 1.12, SM = .5, CXW = 525;            // screen y of the table top · scale of the table · scale in the mirror · world x mapped to the sheet's centre
export const MIRROR_BOX = [130, 236, 820, 304];                // the frame (x, y, w, h), 16 px thick
export function drawParty(ctx, T, o) {
  const [fx, fy, fw, fh] = MIRROR_BOX, th = 16, inner = [fx + th, fy + th, fw - 2 * th, fh - 2 * th], V = o.view || { k: 1, x: 0, y: 0 };
  ctx.save(); ctx.setTransform(V.k, 0, 0, V.k, V.x, V.y);           // v8: o.view = a slow push over the whole room
  paperSheet(ctx, T, ART[0], ART[1], ART[2], ART[3], .6);
  Lk(ctx, { path: rectPath(...ART) }, 'mid');                                             // the room: night blue
  // the mirror: a gilt frame, a violet glass, two seams of bare paper
  Lk(ctx, { path: rectPath(fx - 6, fy - 6, fw + 12, fh + 12) }, 'near');
  Lk(ctx, { path: rectPath(fx, fy, fw, fh), knock: rectPath(...inner) }, 'peach');
  Lk(ctx, { path: rectPath(...inner) }, 'far');
  if (o.refl > 0) {
    ctx.save(); ctx.beginPath(); ctx.rect(...inner); ctx.clip();
    if (o.refl < 1) ctx.clip(wipeRegion([inner[0] - 10, inner[1] - 10, inner[2] + 20, inner[3] + 20], 'right', o.refl, 91, 22, 4));
    Lk(ctx, { path: rectPath(inner[0], inner[1], inner[2], 12) }, 'near', { sheen: 0, trap: 0 });      // the table, seen from below the glass
    const Lm = (part, k, e) => ink(ctx, part, { color: PAL[k], reg: [(INK_REG[k] || [1.4, -.8])[0] / SM, -(INK_REG[k] || [1.4, -.8])[1] / SM], sheen: 1, lw: 1.8 / SM, ...e });
    ctx.translate(540 - CXW * SM, inner[1] + 10 + 722 * SM); ctx.scale(SM, -SM); drawStill(ctx, T, o, Lm);
    ctx.restore();
    if (o.refl < 1) { const bx = [inner[0] - 10, inner[1] - 10, inner[2] + 20, inner[3] + 20], x = wipeFront(bx, 'right', o.refl, 22); squeegee(ctx, [x + 4, inner[1] - 8], [x + 4, inner[1] + inner[3] + 8], [1, 0], { color: PAL.rose, roll: x / 20, handle: .4, scale: .8, bead: 12, seed: 8 }); }
  }
  const seams = new Path2D(); for (const k of [1, 2]) seams.rect(inner[0] + inner[2] * k / 3 - 2.5, inner[1], 5, inner[3]); paperFill(ctx, T, seams);
  // two arches onto the corridor flank the table: the same stepped sunset (the room is inside the hotel)
  for (const [a, b, t] of [[54, 220, 812], [860, 1026, 770]]) {
    const w = b - a, bs = TABLE_Y;
    Lk(ctx, { path: archPath(a, b, t, bs) }, 'near');
    Lk(ctx, { path: archPath(a + 12, b - 12, t + 12, bs) }, 'rose');
    Lk(ctx, { path: archPath(a + w * .22, b - w * .22, t + w * .36, bs) }, 'peach');
    Lk(ctx, { path: archPath(a + w * .34, b - w * .34, t + w * .68, bs) }, 'rose');
  }
  // the bar, down to the foot of the sheet
  Lk(ctx, { path: rectPath(ART[0], TABLE_Y, ART[2], 1000) }, 'near'); Lk(ctx, { path: rectPath(ART[0], TABLE_Y, ART[2], 12) }, 'far');
  // the table: on ice
  const Ls = (part, k, e) => ink(ctx, part, { color: PAL[k], reg: [(INK_REG[k] || [1.4, -.8])[0] / SL, (INK_REG[k] || [1.4, -.8])[1] / SL], sheen: 1, trap: 1, lw: 1.8 / SL, trapOff: [2.2 / SL, -1.6 / SL], ...e });
  ctx.save(); ctx.translate(540 - CXW * SL, TABLE_Y - 722 * SL); ctx.scale(SL, SL); drawStill(ctx, T, o, Ls); ctx.restore();
  ctx.restore();
}
