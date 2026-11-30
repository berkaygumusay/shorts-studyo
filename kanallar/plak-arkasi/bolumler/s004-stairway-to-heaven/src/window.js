// window.js · the Stair Lancet. One tall pointed lancet in a dark ashlar wall; inside it a staircase of gold glass climbs in a zigzag
// through a cobalt night, from the floor (where the lady stands) to a full-width landing, then turns away from us and recedes up a
// narrowing front stair into a doorway of white light in the arch head (the "heaven" is light and glass only: no figure, no sign).
// World units, y down. The lancet is 600 wide (x −300…300), sill 2860, apex −260. The title is carved in the stone above the arch.
// Every piece that can be lit carries a light key; film.js decides, per frame, which keys are lit and in which colour (light map).
import { mulberry, hash } from './lib.js';
import { COL, Pass, smooth, poly, circle, brush, softPoly, INK } from './glass.js';

export const HW = 300, BOT = 2860, SPR = 260, APEX = SPR - 2 * HW * Math.sqrt(3) / 2;   // apex −259.6
export const BORDER = 40, RUBY = 24, FLOOR_Y = 2800;
export const INNER = { x0: -HW + BORDER, x1: HW - BORDER, y1: BOT - BORDER };

// ---------- Pass with a light map ----------
// The light-map context L mirrors every transform and clip; a piece drawn with o.light = 'rgb(…)' also fills its path there.
export class LPass extends Pass {
  constructor(g, s, l) { super(g, s); this.l = l; if (l) this.cx.push(l); }
  clip(path) { for (const c of this.cx) c.clip(path); }
  piece(path, color, o = {}) { super.piece(path, color, o); if (this.l && o.light) { this.l.fillStyle = o.light; this.l.fill(path); } }
  glow(path, light, rule = 'nonzero') { if (this.l && light) { this.l.fillStyle = light; this.l.fill(path, rule); } }
}

// ---------- lancet outline ----------
export function lancetPath(inset = 0) {
  const x0 = -HW + inset, x1 = HW - inset, R = 2 * HW - inset, p = new Path2D();
  p.moveTo(x0, BOT - inset); p.lineTo(x0, SPR);
  const th = Math.acos(HW / R);
  p.arc(HW, SPR, R, Math.PI, Math.PI + th);
  p.arc(-HW, SPR, R, -th, 0);
  p.lineTo(x1, BOT - inset); p.closePath(); return p;
}
function outlineSamples(inset, step) {   // points along the outline (pearls, the fillet vine)
  const out = [], x0 = -HW + inset, x1 = HW - inset, R = 2 * HW - inset, th = Math.acos(HW / R);
  for (let y = BOT - inset - step * .6; y > SPR; y -= step) out.push([x0, y]);
  const n = Math.max(2, Math.round(R * th / step));
  for (let i = 0; i < n; i++) { const a = Math.PI + (i + .5) / n * th; out.push([HW + Math.cos(a) * R, SPR + Math.sin(a) * R]); }
  for (let i = 0; i < n; i++) { const a = -th + (i + .5) / n * th; out.push([-HW + Math.cos(a) * R, SPR + Math.sin(a) * R]); }
  for (let y = SPR + step * .4; y < BOT - inset - step * .3; y += step) out.push([x1, y]);
  return out;
}
// hand-cut lozenge quarries on a jittered lattice (shared vertices: no gaps)
function lozenges(box, d, seed) {
  const J = (k, m) => [k * d + (hash(k * 12.9 + m * 78.2 + seed) - .5) * d * .34, m * d + (hash(k * 39.3 + m * 11.1 + seed * 3) - .5) * d * .34];
  const out = [];
  for (let b = Math.floor(box[1] / d) - 1; b <= Math.ceil(box[3] / d) + 1; b++)
    for (let a = Math.floor(box[0] / d) - 1; a <= Math.ceil(box[2] / d) + 1; a++) {
      if ((a + b) & 1) continue;
      const pts = [J(a - 1, b), J(a, b - 1), J(a + 1, b), J(a, b + 1)], h = hash(a * 3.3 + b * 7.9 + seed);
      out.push({ pts, path: softPoly(pts, .12), c: [a * d, b * d], col: h < .12 ? COL.blue2 : h < .24 ? COL.deepblue : COL.cobalt, id: 20000 + (a + 500) * 197 + b, curl: hash(a * 5.1 + b * 2.3 + seed) });
    }
  return out;
}
function vineCurl(g, c, d, h) {   // a small painted curl in every quarry (grisaille)
  const [x, y] = c, s = h > .5 ? 1 : -1, r = d * .3;
  brush(g, [[x - r * s, y + r * .6], [x - r * .2 * s, y - r * .4], [x + r * .5 * s, y - r * .2], [x + r * .35 * s, y + r * .35], [x, y + r * .15]], d * .085, { w0: .3, w1: .15, color: 'rgba(24,20,40,.42)' });
}
export const QD = 46;
export const QUARRIES = lozenges([INNER.x0 - 10, APEX - 10, INNER.x1 + 10, INNER.y1 + 10], QD, 17);
const PEARLS = outlineSamples(RUBY / 2, 26), FILLET = outlineSamples((RUBY + BORDER) / 2, 3.6);
const OUTER = lancetPath(0), MID = lancetPath(RUBY), INNERP = lancetPath(BORDER);
export { INNERP };

// ---------- the staircase ----------
// Six side-view flights of seven steps zigzag up from the floor to a full-width landing at y 700, then a front stair of nine steps
// recedes up into the doorway of light. STEPS[] is the climbing order (index = light order); each has its path and its centre.
export const K = 40;                                            // thickness of the stair band under the treads
const FLIGHTS = [
  { x0: -110, y0: FLOOR_Y, x1: 160, y1: 2450 }, { x0: 160, y0: 2450, x1: -160, y1: 2100 }, { x0: -160, y0: 2100, x1: 160, y1: 1750 },
  { x0: 160, y0: 1750, x1: -160, y1: 1400 }, { x0: -160, y0: 1400, x1: 160, y1: 1050 }, { x0: 160, y0: 1050, x1: -160, y1: 700 },
];
export const LANDINGS = [
  { x0: 160, x1: INNER.x1 + 4, y: 2450 }, { x0: INNER.x0 - 4, x1: -160, y: 2100 }, { x0: 160, x1: INNER.x1 + 4, y: 1750 },
  { x0: INNER.x0 - 4, x1: -160, y: 1400 }, { x0: 160, x1: INNER.x1 + 4, y: 1050 }, { x0: INNER.x0 - 4, x1: INNER.x1 + 4, y: 700 },
];
export const STEPS = [];
FLIGHTS.forEach((f, fi) => {
  const n = 7, run = (f.x1 - f.x0) / n, rise = (f.y0 - f.y1) / n, dir = Math.sign(run);
  for (let i = 0; i < n; i++) {
    const xa = f.x0 + i * run, xb = f.x0 + (i + 1) * run, yt = f.y0 - (i + 1) * rise;
    const pts = [[xa, yt + rise + K, 1], [xa, yt, 1], [xb, yt, 1], [xb, yt + K, 1]];
    STEPS.push({ kind: 'side', flight: fi, i, pts, path: smooth(pts), c: [(xa + xb) / 2, yt + K * .5], top: [xa, xb, yt], dir, id: 1000 + fi * 10 + i });
  }
  if (fi < LANDINGS.length) STEPS.push({ kind: 'landing', flight: fi, ...landingPiece(LANDINGS[fi], fi) });
});
function landingPiece(L, fi) {
  const pts = [[L.x0, L.y, 1], [L.x1, L.y, 1], [L.x1, L.y + K + 6, 1], [L.x0, L.y + K + 6, 1]];
  return { pts, path: smooth(pts), c: [(L.x0 + L.x1) / 2, L.y + K / 2], top: [L.x0, L.x1, L.y], id: 1100 + fi };
}
// the front stair: steps seen head-on, narrowing as they recede up toward the door (riser band + tread band per step)
export const DOOR = { x: 0, y0: 168, w: 92, top: -70 };        // threshold y, width, apex of its pointed head
const FS_N = 9;
for (let j = 0; j < FS_N; j++) {
  const u0 = j / FS_N, u1 = (j + 1) / FS_N, pw = (u) => 168 - 128 * Math.pow(u, .8), py = (u) => 700 - (700 - DOOR.y0) * (1 - Math.pow(1 - u, 1.35));
  const yb = py(u0), yt = py(u1), ym = yb - (yb - yt) * .58, wb = pw(u0), wm = pw((u0 + u1) / 2), wt = pw(u1);
  const riser = [[-wb, yb, 1], [wb, yb, 1], [wm, ym, 1], [-wm, ym, 1]], tread = [[-wm, ym, 1], [wm, ym, 1], [wt, yt, 1], [-wt, yt, 1]];
  STEPS.push({ kind: 'front', i: j, pts: riser, path: smooth(riser), tread: smooth(tread), treadPts: tread, c: [0, (yb + yt) / 2], top: [-wt, wt, yt], id: 1200 + j * 2 });
}
export const N_STEPS = STEPS.length;
export const STEP_TOP = STEPS.map(s => s.top);
// the side walls of the front stair (they hold it in the light) and the doorway
const FS_WALL = [-1, 1].map(s => smooth([[s * 168, 700, 1], [s * 40, DOOR.y0, 1], [s * 68, DOOR.y0, 1], [s * 214, 700, 1]]));
export function doorPath(inset = 0) {
  const x0 = -DOOR.w / 2 + inset, x1 = DOOR.w / 2 - inset, ys = DOOR.y0 - 150, p = new Path2D();
  p.moveTo(x0, DOOR.y0); p.lineTo(x0, ys); p.quadraticCurveTo(x0, ys - 70, 0, DOOR.top + inset); p.quadraticCurveTo(x1, ys - 70, x1, ys); p.lineTo(x1, DOOR.y0); p.closePath(); return p;
}
// the rays of the head: wedges of pale gold and white glass all round the door (clipped to the head, above the top landing): only light
const RAYC = [0, 60];
export const RAYS = (() => {
  const out = [], n = 28;
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2 - Math.PI / 2 - Math.PI / n, a1 = a0 + Math.PI * 2 / n, r0 = 8, r1 = 1600, jit = (hash(k * 3.1) - .5) * .05;
    const pts = [[RAYC[0] + Math.cos(a0) * r0, RAYC[1] + Math.sin(a0) * r0, 1], [RAYC[0] + Math.cos(a0 + jit) * r1, RAYC[1] + Math.sin(a0 + jit) * r1, 1], [RAYC[0] + Math.cos(a1 + jit) * r1, RAYC[1] + Math.sin(a1 + jit) * r1, 1], [RAYC[0] + Math.cos(a1) * r0, RAYC[1] + Math.sin(a1) * r0, 1]];
    out.push({ path: poly(pts), col: k % 2 ? COL.white : '#e6c98a', id: 1500 + k, k, a: (a0 + a1) / 2 });
  }
  return out;
})();
const HEADCLIP = (() => { const p = new Path2D(); p.rect(-HW - 50, APEX - 100, 2 * HW + 100, 700 - (APEX - 100) + 8); return p; })();
export const HEAD_Y = 700;                                     // everything above the top landing is the head of light

// ---------- stone wall ----------
let stoneTex = null;
function stonePattern(ctx) {
  if (!stoneTex) {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), im = x.createImageData(512, 512), rnd = mulberry(9);
    const N = (u, v, f) => { const X = u * f, Y = v * f, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, h = (p, q) => hash((p % f + f) % f * 57.1 + (q % f + f) % f * 131.7), s = t => t * t * (3 - 2 * t);
      return (h(i, j) * (1 - s(a)) + h(i + 1, j) * s(a)) * (1 - s(b)) + (h(i, j + 1) * (1 - s(a)) + h(i + 1, j + 1) * s(a)) * s(b); };
    for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) {
      const u = i / 512, v = j / 512, n = N(u, v, 4) * .45 + N(u, v, 16) * .3 + N(u, v, 64) * .17 + rnd() * .08, k = (i + j * 512) * 4, val = 150 + (n - .5) * 120;
      im.data[k] = val; im.data[k + 1] = val * .96; im.data[k + 2] = val * .9; im.data[k + 3] = 255;
    }
    x.putImageData(im, 0, 0); stoneTex = c;
  }
  return ctx.createPattern(stoneTex, 'repeat');
}
export const TITLE = { y1: -580, y2: -452, y3: -383 };   // baselines of STAIRWAY, TO HEAVEN, LED ZEPPELIN · 1971 (world)
export function drawStone(S, M, view, o = {}) {
  S.setTransform(M);
  const [vx0, vy0, vx1, vy1] = view, CH = 92;
  for (let row = -40; row < 40; row++) {
    const y0 = BOT + 200 - (row + 1) * CH, y1 = y0 + CH; if (y1 < vy0 - 10 || y0 > vy1 + 10) continue;
    let x = -2600 + hash(row * 7.3) * 160;
    while (x < 2600) {
      const w = 150 + hash(row * 13.1 + x * .01) * 140;
      if (x + w > vx0 - 10 && x < vx1 + 10) { const t = .74 + hash(row * 3.7 + x * .13) * .3; S.fillStyle = `rgb(${(124 * t) | 0},${(115 * t) | 0},${(102 * t) | 0})`; S.fillRect(x + 2, y0 + 2, w - 4, CH - 4); }
      x += w;
    }
  }
  S.globalCompositeOperation = 'destination-over'; S.fillStyle = '#3a342e'; S.fillRect(vx0 - 20, vy0 - 20, vx1 - vx0 + 40, vy1 - vy0 + 40); S.globalCompositeOperation = 'source-over';
  // the splayed embrasure: dressed stone bands stepping in to the glass, a smooth panel above the arch for the inscription
  for (const [ins, col] of [[-80, '#7d7362'], [-62, '#988d78'], [-44, '#867b68'], [-26, '#a59a84'], [-12, '#8d826e']]) { S.fillStyle = col; S.fill(lancetPath(ins)); }
  S.fillStyle = 'rgba(30,26,22,.35)'; S.fillRect(HW + 12, SPR, 18, BOT - SPR);              // shadow inside the right jamb (light from the upper left)
  S.fillStyle = '#9e937d'; S.fillRect(-HW - 130, BOT + 6, 2 * HW + 260, 40);                // sill
  S.fillStyle = '#5d554a'; S.fillRect(-HW - 130, BOT + 46, 2 * HW + 260, 10);
  // the inscription panel above the arch
  S.fillStyle = '#6f675b'; S.fillRect(-500, TITLE.y1 - 150, 1000, TITLE.y3 - TITLE.y1 + 186);
  S.fillStyle = '#5e574d'; S.fillRect(-484, TITLE.y1 - 134, 968, TITLE.y3 - TITLE.y1 + 154);
  S.fillStyle = 'rgba(40,34,28,.5)'; S.fillRect(-500, TITLE.y3 + 36, 1000, 8);
  S.globalCompositeOperation = 'multiply'; S.globalAlpha = .55; const pat = stonePattern(S); pat.setTransform(new DOMMatrix().scale(.55)); S.fillStyle = pat; S.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);
  S.globalAlpha = 1; S.globalCompositeOperation = 'source-over';
  if (o.title) carve(S, o.title, o.gild ?? 1);
  S.globalCompositeOperation = 'destination-out'; S.fillStyle = '#000'; S.fill(OUTER); S.globalCompositeOperation = 'source-over';
}
// incised Roman capitals: dark cut, light lower lip, gilding (the gold is lit by the room light and the sweep, like the stone)
function carve(S, T, gild) {
  S.textAlign = 'center'; S.textBaseline = 'alphabetic';
  for (const r of T) {
    S.font = `${r.w || 600} ${r.size}px Cinzel`; S.letterSpacing = (r.ls || 0) + 'px';
    S.fillStyle = 'rgba(255,240,210,.45)'; S.fillText(r.text, r.x || 0, r.y + 3);
    S.fillStyle = 'rgba(30,22,14,.95)'; S.fillText(r.text, r.x || 0, r.y);
    if (gild > 0) { S.fillStyle = `rgba(246,196,92,${gild})`; S.fillText(r.text, (r.x || 0) - .8, r.y - 1.2); }
  }
  S.letterSpacing = '0px';
}

// ---------- the lancet ----------
// lightOf(key) → 'rgb(…)' or null for every lit key: 'q' (a quarry, with its centre), 'step:i', 'ray:k', 'door', 'border', 'land'.
export function drawLancet(P, view, lightOf, after) {
  const vis = (c, r = 80) => c[0] > view[0] - r && c[0] < view[2] + r && c[1] > view[1] - r && c[1] < view[3] + r;
  P.piece(OUTER, COL.ruby, { id: 900, lead: 7, mat: false, edge: 6 });
  { const ring = new Path2D(); ring.addPath(OUTER); ring.addPath(INNERP); P.glow(ring, lightOf('border'), 'evenodd'); }   // the border's light: the ring only (OUTER/MID are whole lancet shapes)
  P.piece(MID, COL.white, { id: 910, lead: 5, mat: false, edge: 4, paint: g => {   // running vine on the white fillet
    const b = FILLET; g.lineCap = 'round';
    for (let k = 1; k < b.length - 2; k++) {
      const p = b[k], q = b[k + 1]; if (!vis(p, 40)) continue;
      const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, ph = k * .9, o1 = Math.sin(ph) * 4, o2 = Math.sin(ph + .9) * 4;
      g.strokeStyle = 'rgba(44,26,12,.75)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(p[0] + nx * o1, p[1] + ny * o1); g.lineTo(q[0] + nx * o2, q[1] + ny * o2); g.stroke();
      if (k % 4 === 0) { const s = Math.sin(ph) > 0 ? -1 : 1; g.fillStyle = 'rgba(44,26,12,.6)'; g.beginPath(); g.ellipse(p[0] + nx * s * 4.2, p[1] + ny * s * 4.2, 3, 1.5, Math.atan2(dy, dx) + s * .6, 0, 7); g.fill(); }
    }
  } });
  P.save(); P.clip(INNERP);
  // the night: cobalt quarries below the top landing
  for (const q of QUARRIES) { if (q.c[1] < HEAD_Y - 60 || !vis(q.c)) continue; P.piece(q.path, q.col, { id: q.id, lead: 4.4, mat: false, edge: 6, light: lightOf('q', q), paint: g => vineCurl(g, q.c, QD, q.curl) }); }
  // the head of light: rays, the side walls of the front stair, the door
  P.save(); P.clip(HEADCLIP);
  for (const r of RAYS) P.piece(r.path, r.col, { id: r.id, lead: 5, matW: 10, matA: .6, light: lightOf('ray', r) });
  P.restore();
  for (const w of FS_WALL) P.piece(w, '#c9a24e', { id: 1590, lead: 5, matW: 12, light: lightOf('fswall') });
  P.piece(doorPath(), COL.white, { id: 1600, lead: 6, mat: false, light: lightOf('door') });
  P.piece(doorPath(14), '#f4f1e2', { id: 1601, lead: 3.5, mat: false, light: lightOf('door') });
  // the staircase
  for (let s = 0; s < STEPS.length; s++) {
    const st = STEPS[s]; if (!vis(st.c, 260)) continue;
    const L = lightOf('step', s, st);
    if (st.kind === 'front') {
      P.piece(st.path, COL.gold, { id: st.id, lead: 4.5, matW: 8, shade: [0, st.pts[0][1], 0, st.pts[3][1], .35], light: L });
      P.piece(st.tread, '#efd9a0', { id: st.id + 1, lead: 4, mat: false, light: L });
    } else if (st.kind === 'landing') {
      P.piece(st.path, COL.gold, { id: st.id, lead: 5.5, matW: 10, light: L, paint: g => { brush(g, [[st.pts[0][0] + 8, st.top[2] + K * .7], [st.pts[1][0] - 8, st.top[2] + K * .7]], 2.2, { color: 'rgba(60,34,10,.45)' }); } });
    } else {
      const [xa, xb, yt] = st.top;
      P.piece(st.path, s % 2 ? COL.gold : COL.gold2, { id: st.id, lead: 5, matW: 9, shade: [xa, yt + K + 40, xa, yt, .5], light: L, paint: g => {
        brush(g, [[xa + 3 * st.dir, yt + 14], [xa + 3 * st.dir, yt + st.pts[0][1] - st.pts[1][1] - 4]], 7, { w0: .6, w1: .3, color: 'rgba(60,32,8,.8)' });   // the riser's shadow edge
        brush(g, [[xa + 8 * st.dir, yt + K + (xb - xa) * 0 + 30], [xb - 6 * st.dir, yt + K - 4]], 5, { color: 'rgba(60,32,8,.6)' });                          // the underside
        g.strokeStyle = g.__col; g.lineWidth = 3.4; g.globalAlpha = .95; g.beginPath(); g.moveTo(xa + 7 * st.dir, yt + 7); g.lineTo(xb - 5 * st.dir, yt + 7); g.stroke(); g.globalAlpha = 1;   // scraped highlight along the tread
      } });
    }
  }
  if (after) after(P);
  P.restore();
  P.lead(INNERP, 6);
  for (const [x, y] of PEARLS) if (vis([x, y], 30)) P.piece(circle(x, y, 7), COL.gold, { id: 700 + x * 3 + y, lead: 3, mat: false });
  // outside iron saddle bars across the lancet
  for (const y of [2570, 2220, 1870, 1520, 1238, 820, 470, 120]) if (y > view[1] - 20 && y < view[3] + 20) P.surf(poly([[-HW - 8, y - 4], [HW + 8, y - 4], [HW + 8, y + 4], [-HW - 8, y + 4]]), '#18191c');
}
