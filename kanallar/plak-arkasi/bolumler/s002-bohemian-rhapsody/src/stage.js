// stage.js · behind the curtain. Drawn in STAGE coordinates = screen pixels at the full push-in (film.js maps them into the
// proscenium opening at the cover framing, so the same drawing grows into the frame as the camera passes through the seam).
// The back wall is the crown dial again, as a giant six-panel fan (match-cut on shape): its lit panels say where we are in the song.
// Figures are deco: ~7 heads tall, tapered, faceted lacquer planes lit from the upper left, gold keylines, no black outlines.
import * as D from './deco.js';
import { segA, litSegment, SEGS, P } from './theatre.js';
const { C, clamp, lerp, mix, goldGrad, gline, toPath, arcPts } = D;

export const FAN = { x: 540, y: 1012, r0: 170, r1: 540, rb: 392, sock: 24, ring: 566 };
export const FLOOR_Y = 1012, VP = [540, 690];              // the back wall meets the floor at 1012; boards run to VP
export const STAND = 1196;                                  // where the figures stand (stage px; film.js STF puts this line on screen y 1360, just above the block at 1400)
const vgrad = (g, y0, y1, stops) => { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };

// ---------- back wall: lacquer, a sunburst behind the fan, the fan (lit panels = sections reached) ----------
export function backWall(g, lit, { dim = 0, chase = -1, rot = 0, chaseK = .35, fold = 0, door = null } = {}) {
  g.fillStyle = vgrad(g, 0, FLOOR_Y, [[0, '#0a0807'], [1, '#17120c']]); g.fillRect(-200, -200, 1480, FLOOR_Y + 200);
  // the turning rays wrap every two ray steps, so the half fan never runs out of rays at one side (its ends sit below the floor line)
  const rl = rot % (2 * (Math.PI + .4) / 47), rw = rot % (2 * D.TAU / 48);
  D.sunburst(g, FAN.x, FAN.y, { rays: 48, r0: FAN.ring + 20, r1: 1400, a0: Math.PI - .2, a1: Math.PI * 2 + .2, mode: 'lines', w: 2.4, alpha: .26, sheen: .5, rot: rl });
  D.sunburst(g, FAN.x, FAN.y, { rays: 48, r0: 0, r1: 1400, mode: 'wedges', colorA: 'rgba(201,162,75,.05)', rot: rw });
  if (door && fold > 0) doorway(g, door);
  // the fan: two halves hinged at the hub. fold 0 = the dial; fold 1 = both halves swung down behind the floor (a symmetric split)
  for (const side of [-1, 1]) {
    g.save(); g.translate(FAN.x, FAN.y); g.rotate(side * fold * Math.PI * .55); g.translate(-FAN.x, -FAN.y);
    fanHalf(g, side, lit, dim, chase, chaseK);
    g.restore();
  }
}
function fanHalf(g, side, lit, dim, chase, chaseK) {
  const bb = [FAN.x - 600, FAN.y - 600, FAN.x + 600, FAN.y], A0 = side < 0 ? Math.PI : Math.PI * 1.5, A1 = side < 0 ? Math.PI * 1.5 : Math.PI * 2;
  const hp = new Path2D(); hp.moveTo(FAN.x, FAN.y); hp.arc(FAN.x, FAN.y, FAN.ring, A0, A1); hp.closePath();
  const hg = g.createRadialGradient(FAN.x - 120, FAN.y - 300, 20, FAN.x, FAN.y, FAN.ring); hg.addColorStop(0, '#241c13'); hg.addColorStop(1, '#070605'); g.fillStyle = hg; g.fill(hp);
  for (let i = 0; i <= 36; i++) { const a = Math.PI + Math.PI * i / 36; if (a < A0 - 1e-6 || a > A1 + 1e-6) continue; const big = i % 6 === 0, r0 = FAN.ring - (big ? 34 : 22);
    gline(g, [[FAN.x + Math.cos(a) * r0, FAN.y + Math.sin(a) * r0], [FAN.x + Math.cos(a) * (FAN.ring - 6), FAN.y + Math.sin(a) * (FAN.ring - 6)]], { w: big ? 3 : 1.6, bb }); }
  gline(g, arcPts(FAN.x, FAN.y, FAN.ring, A0, A1, 40), { w: 3, double: 6, bb });
  for (let i = side < 0 ? 0 : 3; i < (side < 0 ? 3 : SEGS); i++) {
    const [a0, a1] = segA(i), p = new Path2D(); p.arc(FAN.x, FAN.y, FAN.r1, a0, a1); p.arc(FAN.x, FAN.y, FAN.r0, a1, a0, true); p.closePath();
    const gr = g.createLinearGradient(FAN.x - 400, FAN.y - 450, FAN.x + 400, FAN.y); gr.addColorStop(0, '#2d241a'); gr.addColorStop(1, '#0b0907'); g.fillStyle = gr; g.fill(p);
    const L = (lit[i] || 0) * (1 - dim) + (i === chase ? chaseK : 0);
    g.save(); g.globalAlpha = .62; litSegment(g, FAN.x, FAN.y, i, FAN.r0, FAN.r1, FAN.rb, L, FAN.sock); g.restore();   // the backdrop glows less than the crown (the curtain stays the one saturated area)
    if (L > 0) litSegment(g, FAN.x, FAN.y, i, FAN.r0, FAN.r0 + 1, FAN.rb, L, FAN.sock);   // …but its bulbs burn at full
    gline(g, [...arcPts(FAN.x, FAN.y, FAN.r1, a0, a1, 24), ...arcPts(FAN.x, FAN.y, FAN.r0, a1, a0, 12)], { w: 2.8, closed: true, bb, sheen: .3 + i * .08 });
  }
  const hub = new Path2D(); hub.moveTo(FAN.x, FAN.y); hub.arc(FAN.x, FAN.y, FAN.r0 - 14, A0, A1); hub.closePath();
  const pg = g.createRadialGradient(FAN.x, FAN.y, 6, FAN.x, FAN.y, FAN.r0); pg.addColorStop(0, '#2a2016'); pg.addColorStop(1, '#070605'); g.fillStyle = pg; g.fill(hub);
  for (let i = 1; i < 12; i++) { const a = Math.PI + Math.PI * i / 12; if (a < A0 || a > A1) continue; gline(g, [[FAN.x + Math.cos(a) * 60, FAN.y + Math.sin(a) * 60], [FAN.x + Math.cos(a) * (FAN.r0 - 30), FAN.y + Math.sin(a) * (FAN.r0 - 30)]], { w: 1.6, alpha: .7, bb }); }
  gline(g, arcPts(FAN.x, FAN.y, FAN.r0 - 14, A0, A1, 20), { w: 3, bb });
}
// ---------- the doorway behind the fan: a stepped arch full of light, a road running away, and wind blowing out of it ----------
// door = { light 0..1, phase (beats, for the wind) }
export const DOOR = { x: 540, base: FLOOR_Y, w: 330, h: 560 };
export function doorPath() { return toPath(D.stepArchPts(DOOR.x, DOOR.base, DOOR.w, DOOR.h, { steps: 3, crown: 'round' }), true); }
function doorway(g, { light = 1, phase = 0 }) {
  const arch = D.stepArchPts(DOOR.x, DOOR.base, DOOR.w, DOOR.h, { steps: 3, crown: 'round' }), path = toPath(arch, true);
  g.save(); g.clip(path);
  const sky = vgrad(g, DOOR.base - DOOR.h, DOOR.base, [[0, mix('#1a140d', '#f6e7c4', light)], [.7, mix('#120e0a', '#fff6e2', light)], [1, mix('#0c0907', '#ffe2a6', light)]]);
  g.fillStyle = sky; g.fillRect(DOOR.x - 200, DOOR.base - DOOR.h - 10, 400, DOOR.h + 20);
  // the road: a pale strip to a far vanishing point, gold edges
  const vx = DOOR.x, vy = DOOR.base - 130;
  g.fillStyle = mix('#2a2016', '#c9a24b', light * .6); g.beginPath(); g.moveTo(vx - 4, vy); g.lineTo(vx + 4, vy); g.lineTo(vx + 120, DOOR.base); g.lineTo(vx - 120, DOOR.base); g.closePath(); g.fill();
  g.fillStyle = mix('#120e0a', '#3a2c1a', light); g.fillRect(DOOR.x - 200, vy, 400, 2);
  D.sunburst(g, vx, vy, { rays: 24, r0: 10, r1: 420, a0: Math.PI, a1: Math.PI * 2, mode: 'lines', w: 2, alpha: .35 * light });
  g.restore();
  const outer = D.stepArchPts(DOOR.x, DOOR.base, DOOR.w + 34, DOOR.h + 22, { steps: 3, crown: 'round' });
  gline(g, outer, { w: 3, double: 6, glow: .5 * light }); gline(g, arch, { w: 2 });
}
// wind out of the door: Cassandre speed lines flying toward us from the doorway (phase in beats keeps them moving)
export function wind(g, k, phase) {
  if (k <= 0) return;
  const cx = DOOR.x, cy = DOOR.base - DOOR.h * .45;
  for (let i = 0; i < 14; i++) {
    const a = Math.PI + .25 + (Math.PI - .5) * D.hash(i * 1.37), f = (phase * .55 + D.hash(i * 7.1)) % 1, r = 60 + 900 * f * f;
    const x = cx + Math.cos(a) * r * 1.1, y = cy + Math.sin(a) * r * .55 + 260 * f;
    D.speedLines(g, x, y, a, { n: 1, len: 90 + 260 * f, spread: 0, w: 2 + 5 * f, color: '#fff1cf', alpha: k * (1 - f) * .8, seed: i + 1 });
  }
}
// ---------- the grand piano (the author's instrument), side view; lid 0..1 open, glow 0..1 light on the keys ----------
export function piano(g, x, y, { lid = 0, glow = 0 } = {}) {
  // seen from the house: the long curved side faces us, keyboard end at x (right), tail to the left; y = floor.
  // Lid closed: a black lacquer body. Lid open: it rises from the hinge side and shows the gold harp and strings inside.
  const L = 380, top = y - 215, base = y - 140;
  const bp = new Path2D(); bp.moveTo(x, top); bp.lineTo(x, base); bp.lineTo(x - L + 40, base); bp.quadraticCurveTo(x - L - 24, base, x - L, top + 28); bp.quadraticCurveTo(x - L + 12, top, x - L + 96, top); bp.closePath();
  const bg = g.createLinearGradient(x - L, top, x, base); bg.addColorStop(0, '#3a2e22'); bg.addColorStop(.5, '#120e0a'); bg.addColorStop(1, '#060504'); g.fillStyle = bg; g.fill(bp);
  // the lid: hinged along the top edge, it lifts toward us (seen as a slab rising above the body); inside: the gold harp and strings
  const rise = 150 * lid, tail = [x - L + 96, top], key = [x, top];
  if (lid > .02) {
    const inner = new Path2D(); inner.moveTo(tail[0] - 40, top); inner.lineTo(key[0], top); inner.lineTo(key[0] - 10, top - rise); inner.quadraticCurveTo(tail[0] - 60, top - rise * .6, tail[0] - 70, top - rise * .2); inner.closePath();
    const ig = g.createLinearGradient(0, top - rise, 0, top); ig.addColorStop(0, '#6f5220'); ig.addColorStop(1, '#c9a24b');
    g.save(); g.fillStyle = ig; g.globalAlpha = .9; g.fill(inner); g.clip(inner);
    for (let k = 0; k < 26; k++) { const sx = lerp(tail[0] - 60, key[0] - 6, k / 25); gline(g, [[sx, top], [sx + 30, top - rise]], { w: 1, color: '#fff1cf', alpha: .55 }); }
    g.restore();
    gline(g, [[tail[0] - 70, top - rise * .2], [key[0] - 10, top - rise]], { w: 2.4 });     // the lid's edge
    gline(g, [[x - 120, top], [x - 110, top - rise * .9]], { w: 2 });                       // prop stick
  }
  gline(g, [[x - L + 96, top], [x, top], [x, base], [x - L + 40, base]], { w: 2 });
  gline(g, [[x - L + 40, base], [x - L + 12, base - 4], [x - L, top + 28]], { w: 1.4, alpha: .7 });
  // legs + pedal lyre
  for (const lx of [x - 34, x - L + 70]) { const lp = [[lx - 13, base], [lx + 13, base], [lx + 7, y], [lx - 7, y]]; g.fillStyle = '#0c0907'; g.fill(toPath(lp, true)); gline(g, [lp[0], lp[3]], { w: 1.4, alpha: .8 }); }
  gline(g, [[x - 150, base], [x - 150, y - 22]], { w: 2 }); gline(g, [[x - 170, y - 22], [x - 130, y - 22]], { w: 2 });
  // keyboard: the key slip seen end-on, ivory keys and a music stand
  g.fillStyle = mix('#cbbd9f', '#fff6e2', glow); g.fillRect(x, top + 26, 46, 18);
  for (let k = 0; k < 6; k++) { g.fillStyle = '#0a0806'; g.fillRect(x + 4 + k * 7, top + 26, 3, 10); }
  gline(g, [[x, top + 26], [x + 46, top + 26], [x + 46, top + 44], [x, top + 44]], { w: 1.4 });
  gline(g, [[x - 40, top], [x - 22, top - 70]], { w: 2.2 }); gline(g, [[x - 50, top - 60], [x - 8, top - 74]], { w: 2.2 });
  if (glow > 0) D.glow(g, x + 20, top + 30, 140, '#ffd88a', .55 * glow);
  // bench
  g.fillStyle = '#100c09'; g.fillRect(x + 54, y - 100, 76, 16); gline(g, [[x + 54, y - 100], [x + 130, y - 100]], { w: 1.8 });
  for (const bx of [x + 62, x + 122]) gline(g, [[bx, y - 84], [bx, y]], { w: 2.2 });
}
// ---------- the floor: lacquer boards in one-point perspective to VP, gold seams ----------
export function floor(g) {
  g.fillStyle = vgrad(g, FLOOR_Y, 1400, [[0, '#14100b'], [1, '#070504']]); g.fillRect(-200, FLOOR_Y, 1480, 600);
  gline(g, [[-50, FLOOR_Y], [1130, FLOOR_Y]], { w: 3, double: 5, bb: [0, FLOOR_Y - 8, 1080, FLOOR_Y + 8] });
  g.save(); g.beginPath(); g.rect(-200, FLOOR_Y + 6, 1480, 600); g.clip();
  for (let i = -9; i <= 9; i++) { const xb = 540 + i * 150; const k = (FLOOR_Y - VP[1]) / (1400 - VP[1]); const xt = lerp(VP[0], xb, k);
    gline(g, [[xt, FLOOR_Y], [xb, 1400]], { w: 1.2, alpha: .45, bb: [0, FLOOR_Y, 1080, 1400] }); }
  for (let j = 1; j < 6; j++) { const y = FLOOR_Y + (1400 - FLOOR_Y) * Math.pow(j / 6, 1.7); gline(g, [[-50, y], [1130, y]], { w: 1, alpha: .25 }); }
  g.restore();
}
// a follow spot from the flies: an airbrushed cone and its pool on the floor. a = level (ignition overshoot allowed)
export function spot(g, x, a, { w = 170, top = 200, y = STAND - 6, warm = 0 } = {}) {
  if (a <= 0) return;
  const A = Math.min(a, 1.5), col = warm ? '255,214,150' : '255,240,214';
  g.save(); g.globalCompositeOperation = 'lighter';
  const cone = g.createLinearGradient(0, top, 0, y);
  cone.addColorStop(0, `rgba(${col},${.02 * A})`); cone.addColorStop(1, `rgba(${col},${.20 * A})`);
  g.fillStyle = cone; g.beginPath(); g.moveTo(x - 28, top); g.lineTo(x + 28, top); g.lineTo(x + w, y); g.lineTo(x - w, y); g.closePath(); g.fill();
  g.translate(x, y); g.scale(1, .16);
  const pool = g.createRadialGradient(0, 0, 0, 0, 0, w * 1.15); pool.addColorStop(0, `rgba(${col},${.62 * A})`); pool.addColorStop(.7, `rgba(${col},${.30 * A})`); pool.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = pool; g.fillRect(-w * 1.2, -w * 1.2, w * 2.4, w * 2.4);
  g.restore();
}

// ---------- deco figures ----------
// The young man. (x, y) = between his feet; h = height. pose: {bow 0..1 head down, turn −1..1 (3/4 view), armL/armR: [shoulder, elbow] radians
// from hanging straight down (positive = outward/up), stride −1..1, lean}. lit = rim light 0..1. shadow = draw as one flat silhouette colour.
export function man(g, x, y, h, pose = {}, { lit = 1, shadow = null, dark = 0 } = {}) {
  const u = h / 7.2, { bow = 0, turn = 0, armL = [.12, .1], armR = [.12, .1], stride = 0, lean = 0, back = false } = pose;   // back: seen from behind (walking away)
  const dk = (c) => dark > 0 ? mix(c, '#080605', dark) : c;   // out of the light: every plane sinks toward the ground
  const sx = 1 - .32 * Math.abs(turn), dir = Math.sign(turn) || 1;
  const P_ = (px, py) => [x + px * u * sx + lean * (y - py) * .0, py];
  const top = y - h, shY = top + 1.3 * u, waist = top + 3.15 * u, hip = top + 3.65 * u;
  const lightC = shadow || dk('#40342a'), darkC = shadow || dk('#100c09'), skin = shadow || dk('#d9b48f'), skinD = shadow || dk('#8a6347');
  const fill = (pts, c) => { g.fillStyle = c; g.fill(toPath(pts, true)); };
  const rim = (pts, w = 1.5, a = .85) => { if (!shadow && lit > 0) gline(g, pts, { w, alpha: a * lit, sheen: .45 }); };
  g.save(); g.translate(lean * u * .4, 0);
  // legs (behind the jacket hem); stride swings the feet apart
  for (const s of [-1, 1]) {
    const fx = s * (.24 + .05) + stride * s * .55 * (s > 0 ? 1 : -1) * .5 + stride * .18;
    const pts = [P_(s * .06, hip), P_(s * .56, hip), P_(fx + s * .14, y - .1 * u), P_(fx + s * .36, y), P_(fx - s * .16, y), P_(fx - s * .1, y - .1 * u)];
    fill(pts, s < 0 ? lightC : darkC);
    if (s < 0) rim([pts[1], pts[2]], 1.4, .6);
  }
  // arms (behind for the far side when turned)
  const arm = (s, [a1, a2]) => {
    const sh = [x + s * 1.0 * u * sx, shY + .12 * u], L1 = 1.45 * u, L2 = 1.35 * u;
    const ang1 = s * a1, el = [sh[0] + Math.sin(ang1) * L1, sh[1] + Math.cos(ang1) * L1];
    const ang2 = ang1 + s * a2, hd = [el[0] + Math.sin(ang2) * L2, el[1] + Math.cos(ang2) * L2];
    const w1 = .26 * u, w2 = .2 * u, n1 = [Math.cos(ang1) * w1, -Math.sin(ang1) * w1], n2 = [Math.cos(ang2) * w2, -Math.sin(ang2) * w2];
    const pts = [[sh[0] - n1[0], sh[1] - n1[1]], [el[0] - n1[0], el[1] - n1[1]], [hd[0] - n2[0], hd[1] - n2[1]], [hd[0] + n2[0], hd[1] + n2[1]], [el[0] + n1[0], el[1] + n1[1]], [sh[0] + n1[0], sh[1] + n1[1]]];
    fill(pts, s < 0 ? lightC : darkC);
    g.beginPath(); g.ellipse(hd[0] + Math.sin(ang2) * .16 * u, hd[1] + Math.cos(ang2) * .16 * u, .17 * u, .24 * u, -ang2, 0, D.TAU); g.fillStyle = s < 0 ? skin : skinD; g.fill();
    if (s < 0) rim([pts[0], pts[1], pts[2]], 1.4, .7);
  };
  arm(turn > 0 ? 1 : -1, turn > 0 ? armR : armL);
  // jacket: two faceted planes split on the axis, lit (left) and shade (right); tapered streamline
  const jl = [P_(0, shY - .05 * u), P_(-1.08, shY + .08 * u), P_(-.98, shY + .5 * u), P_(-.56, waist), P_(-.64, hip), P_(0, hip + .12 * u)];
  const jr = jl.map(([px, py]) => [2 * x - px, py]);
  const gl = g.createLinearGradient(x - u, shY, x, hip); gl.addColorStop(0, shadow || mix(lightC, '#6a5644', .4 * lit)); gl.addColorStop(1, lightC);
  fill(jl, gl); fill(jr, darkC);
  rim([jl[1], jl[2], jl[3], jl[4]], 1.8, .9);
  if (!shadow && back) gline(g, [P_(0, shY + .1 * u), P_(0, hip)], { w: 1.4, alpha: .6 });   // the jacket's back seam
  if (!shadow && !back) {
    // lapels (gold V) and the crimson cravat: the one accent on him (the curtain's colour = the confession)
    gline(g, [P_(-.34, shY - .02 * u), P_(0, top + 2.35 * u), P_(.34, shY - .02 * u)], { w: 1.6, alpha: .9 });
    fill([P_(-.13, shY), P_(.13, shY), P_(.05, shY + .55 * u), P_(-.05, shY + .55 * u)], dk('#a8202b'));
  }
  arm(turn > 0 ? -1 : 1, turn > 0 ? armL : armR);
  // neck + head (tilts forward with bow)
  const nk = [x + turn * .12 * u, shY - .05 * u];
  fill([[nk[0] - .17 * u, nk[1]], [nk[0] - .15 * u, nk[1] - .45 * u], [nk[0] + .15 * u, nk[1] - .45 * u], [nk[0] + .17 * u, nk[1]]], shadow || skinD);
  g.save(); g.translate(nk[0], nk[1] - .4 * u); g.rotate(-bow * .5 * dir * (turn ? 1 : 0) + bow * .02); g.translate(0, bow * .22 * u);
  const hx = turn * .1 * u, hy = -.55 * u;
  g.beginPath(); g.ellipse(hx, hy, .36 * u * (1 - .1 * Math.abs(turn)), .5 * u, 0, 0, D.TAU);
  if (shadow) { g.fillStyle = shadow; g.fill(); }
  else { const hg = g.createLinearGradient(hx - .4 * u, hy - .5 * u, hx + .4 * u, hy + .4 * u); hg.addColorStop(0, dk('#f0cfa8')); hg.addColorStop(.5, skin); hg.addColorStop(1, skinD); g.fillStyle = hg; g.fill(); }
  // slicked hair (a lacquer cap with a gold wave line), side-parted
  const hair = [[hx - .4 * u, hy + .02 * u], [hx - .38 * u, hy - .38 * u], [hx - .1 * u, hy - .58 * u], [hx + .3 * u, hy - .52 * u], [hx + .42 * u, hy - .15 * u], [hx + .38 * u, hy + .05 * u], [hx + .22 * u, hy - .22 * u], [hx - .12 * u, hy - .3 * u]];
  fill(hair, shadow || '#141009');
  if (!shadow && back) { g.beginPath(); g.ellipse(hx, hy - .02 * u, .37 * u, .5 * u, 0, 0, D.TAU); g.fillStyle = '#141009'; g.fill(); gline(g, arcPts(hx, hy, .36 * u, Math.PI * .75, Math.PI * 1.3, 12, .5 * u), { w: 1.5, alpha: .8 * lit }); }
  else if (!shadow) {
    gline(g, [[hx - .3 * u, hy - .32 * u], [hx, hy - .48 * u], [hx + .3 * u, hy - .4 * u]], { w: 1.2, alpha: .7 });
    // face: arc eyes (closed when bowed), one-stroke nose — only when he faces us
    if (Math.abs(turn) < .6) {
      const ey = hy + .02 * u + bow * .04 * u;
      g.strokeStyle = '#3a2416'; g.lineWidth = Math.max(1.4, u * .035); g.lineCap = 'round';
      for (const s of [-1, 1]) { g.beginPath(); if (bow > .4) g.arc(hx + s * .15 * u, ey, .08 * u, .15 * Math.PI, .85 * Math.PI); else g.ellipse(hx + s * .15 * u, ey, .085 * u, .035 * u, 0, 0, D.TAU); g.stroke(); }
      g.beginPath(); g.moveTo(hx - .02 * u, ey + .04 * u); g.lineTo(hx + .04 * u, ey + .2 * u); g.lineTo(hx - .03 * u, ey + .22 * u); g.stroke();
      g.beginPath(); g.moveTo(hx - .08 * u, ey + .33 * u); g.lineTo(hx + .08 * u, ey + .33 * u); g.stroke();
    }
    gline(g, arcPts(hx, hy, .36 * u, Math.PI * .75, Math.PI * 1.3, 12, .5 * u), { w: 1.5, alpha: .8 * lit });
  }
  g.restore();
  g.restore();
}
// The mother: long gown, hair in a bun, 3/4 view facing right; hand to her mouth (k 0..1) and the other reaching (reach 0..1).
export function mother(g, x, y, h, { mouth = 1, reach = 0, lit = 1 } = {}) {
  const u = h / 7.2, top = y - h, shY = top + 1.3 * u, waist = top + 3.0 * u;
  const lightC = '#3a2f37', darkC = '#110d10', skin = '#d9b48f', skinD = '#8a6347';
  const fill = (pts, c) => { g.fillStyle = c; g.fill(toPath(pts, true)); };
  // gown: a tapered column that flares to the floor, two planes
  const gl = [[x, shY - .05 * u], [x - .8 * u, shY + .1 * u], [x - .5 * u, waist], [x - 1.05 * u, y], [x, y]];
  const gr = [[x, shY - .05 * u], [x + .72 * u, shY + .1 * u], [x + .46 * u, waist], [x + .95 * u, y], [x, y]];
  const gg = g.createLinearGradient(x - u, shY, x, y); gg.addColorStop(0, '#5a4652'); gg.addColorStop(1, lightC);
  fill(gl, gg); fill(gr, darkC);
  gline(g, [gl[1], gl[2], gl[3]], { w: 1.6, alpha: .8 * lit });
  for (const k of [.3, .62]) gline(g, [[lerp(x, x - .5 * u, k * .4), lerp(waist, y, k)], [lerp(x, x - 1.05 * u, k), y - 2]], { w: 1, alpha: .35 * lit });
  // far arm reaching toward him (right)
  const sh = [x + .62 * u, shY + .15 * u], ang = lerp(.25, 1.25, reach), L = 2.5 * u;
  const hd = [sh[0] + Math.sin(ang) * L, sh[1] + Math.cos(ang) * L * .95];
  fill([[sh[0] - .16 * u, sh[1]], [hd[0], hd[1] - .1 * u], [hd[0] + .05 * u, hd[1] + .12 * u], [sh[0] + .12 * u, sh[1] + .25 * u]], darkC);
  g.beginPath(); g.ellipse(hd[0] + .1 * u, hd[1], .2 * u, .14 * u, ang - Math.PI / 2, 0, D.TAU); g.fillStyle = skinD; g.fill();
  // head, bun
  const hx = x + .12 * u, hy = top + .55 * u;
  fill([[x - .12 * u, shY], [x - .08 * u, shY - .45 * u], [x + .2 * u, shY - .45 * u], [x + .18 * u, shY]], skinD);
  g.beginPath(); g.ellipse(hx, hy, .33 * u, .48 * u, .12, 0, D.TAU);
  const hg = g.createLinearGradient(hx - .4 * u, hy - .5 * u, hx + .4 * u, hy + .4 * u); hg.addColorStop(0, '#f0cfa8'); hg.addColorStop(.5, skin); hg.addColorStop(1, skinD); g.fillStyle = hg; g.fill();
  g.beginPath(); g.ellipse(hx - .32 * u, hy - .2 * u, .26 * u, .24 * u, 0, 0, D.TAU); g.fillStyle = '#1a1312'; g.fill();
  fill([[hx - .36 * u, hy + .1 * u], [hx - .3 * u, hy - .36 * u], [hx, hy - .52 * u], [hx + .32 * u, hy - .3 * u], [hx + .1 * u, hy - .22 * u], [hx - .15 * u, hy - .1 * u]], '#1a1312');
  gline(g, [[hx - .45 * u, hy - .3 * u], [hx - .2 * u, hy - .44 * u], [hx + .1 * u, hy - .5 * u]], { w: 1.2, alpha: .6 });
  g.strokeStyle = '#3a2416'; g.lineWidth = Math.max(1.3, u * .035); g.lineCap = 'round';
  g.beginPath(); g.arc(hx + .14 * u, hy, .07 * u, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke();   // brows raised: worry
  g.beginPath(); g.ellipse(hx + .14 * u, hy + .07 * u, .07 * u, .03 * u, 0, 0, D.TAU); g.stroke();
  // near arm: hand to her mouth
  const s2 = [x - .7 * u, shY + .15 * u], el = [x - .55 * u, shY + 1.35 * u], hd2 = [lerp(x - .45 * u, hx + .12 * u, mouth), lerp(shY + 2.4 * u, hy + .3 * u, mouth)];
  const g2 = g.createLinearGradient(s2[0] - u, s2[1], s2[0], hd2[1]); g2.addColorStop(0, '#5a4652'); g2.addColorStop(1, lightC);
  fill([[s2[0] - .2 * u, s2[1]], [el[0] - .2 * u, el[1]], [hd2[0] - .1 * u, hd2[1]], [hd2[0] + .12 * u, hd2[1] + .1 * u], [el[0] + .2 * u, el[1]], [s2[0] + .2 * u, s2[1]]], g2);
  g.beginPath(); g.ellipse(hd2[0], hd2[1], .16 * u, .2 * u, 0, 0, D.TAU); g.fillStyle = skin; g.fill();
  gline(g, [[s2[0] - .2 * u, s2[1]], [el[0] - .2 * u, el[1]], [hd2[0] - .1 * u, hd2[1]]], { w: 1.4, alpha: .8 * lit });
}

// ---------- the chorus: tiers of busts flanking the axis (people become pattern). rise 0..1 per row, sway −1..1 per row ----------
export function choir(g, rows) {
  const tiers = [{ y: 1010, n: 3, h: 150, x0: 70, x1: 330 }, { y: 920, n: 3, h: 128, x0: 92, x1: 300 }, { y: 836, n: 3, h: 108, x0: 116, x1: 276 }];
  for (let r = tiers.length - 1; r >= 0; r--) {
    const T = tiers[r], R_ = rows[r] || { rise: 0, sway: 0, mouth: 0 }; if (R_.rise <= 0) continue;
    const dy = (1 - R_.rise) * (T.h + 40);
    for (const s of [-1, 1]) {
      g.save(); g.beginPath(); g.rect(-100, 0, 1280, T.y + 2); g.clip();
      // the riser: a lacquer step with a gold nosing
      const rx0 = s < 0 ? -100 : 1080 - T.x1 - 70, rw = T.x1 + 170;
      g.fillStyle = '#0e0b08'; g.fillRect(rx0, T.y - 30 + dy, rw, 60);
      gline(g, [[rx0, T.y - 30 + dy], [rx0 + rw, T.y - 30 + dy]], { w: 1.6, alpha: .8 });
      for (let i = 0; i < T.n; i++) {
        const xl = lerp(T.x0, T.x1, T.n === 1 ? .5 : i / (T.n - 1)), xx = s < 0 ? xl : 1080 - xl, yy = T.y + dy, u = T.h / 2.2;
        const tilt = R_.sway * .12 * s;
        g.save(); g.translate(xx, yy); g.rotate(tilt);
        const body = [[-1.05 * u, 0], [-.95 * u, -.85 * u], [-.35 * u, -1.15 * u], [.35 * u, -1.15 * u], [.95 * u, -.85 * u], [1.05 * u, 0]];
        const bg = g.createLinearGradient(-u, -u, u, 0); bg.addColorStop(0, '#3a2f26'); bg.addColorStop(1, '#0e0b08'); g.fillStyle = bg; g.fill(toPath(body, true));
        g.beginPath(); g.ellipse(0, -1.55 * u, .36 * u, .48 * u, 0, 0, D.TAU); g.fillStyle = '#1a1410'; g.fill();
        gline(g, arcPts(0, -1.55 * u, .36 * u, Math.PI * .8, Math.PI * 1.75, 14, .48 * u), { w: 2.2, alpha: 1 });
        gline(g, [body[1], body[2], body[3], body[4]], { w: 1.4, alpha: .7 });
        if (R_.mouth > 0) { g.beginPath(); g.ellipse(0, -1.38 * u, .12 * u, .16 * u * R_.mouth, 0, 0, D.TAU); g.fillStyle = `rgba(255,214,150,${.85 * R_.mouth})`; g.fill(); }   // singing: a lit open mouth
        g.restore();
      }
      g.restore();
    }
  }
}
// ---------- the scales of judgement, hanging from the flies on the axis. tilt radians, drop 0..1 (0 = up in the flies) ----------
export function scales(g, { tilt = 0, drop = 1 } = {}) {
  if (drop <= 0) return;
  const px = 540, py = lerp(120, 470, drop), half = 210, hang = 150;
  gline(g, [[px, -200], [px, py - 30]], { w: 2.2 });
  g.save(); g.translate(px, py);
  // finial: a stepped gold diamond
  D.drawShape(g, [[0, -46], [22, -24], [0, -2], [-22, -24]], { lw: 2 });
  g.rotate(tilt);
  const beam = [[-half, -6], [half, -6], [half, 6], [-half, 6]];
  g.fillStyle = goldGrad(g, -half, -10, half, 10, { sheen: .45 }); g.fill(toPath(beam, true)); gline(g, [...beam, beam[0]], { w: 1.2 });
  g.restore();
  for (const s of [-1, 1]) {
    const ex = px + Math.cos(tilt) * half * s, ey = py + Math.sin(tilt) * half * s, by = ey + hang;
    for (const k of [-1, 0, 1]) gline(g, [[ex, ey], [ex + k * 52, by]], { w: 1.2, alpha: .9 });
    const pan = new Path2D(); pan.moveTo(ex - 64, by); pan.quadraticCurveTo(ex, by + 52, ex + 64, by); pan.closePath();
    g.fillStyle = goldGrad(g, ex - 64, by, ex + 64, by + 40, { sheen: .55 }); g.fill(pan);
    gline(g, [[ex - 64, by], [ex + 64, by]], { w: 2 });
  }
  D.glow(g, px, py, 60, '#ffcf7a', .25);
}
// ---------- a deco thunderbolt: stepped zigzag, gold with an ivory core; k = flash level ----------
export function bolt(g, x, top, bot, s, k) {
  if (k <= 0) return;
  const n = 5, pts = []; for (let i = 0; i <= n; i++) { const y = lerp(top, bot, i / n); pts.push([x + (i % 2 ? 60 : -60) * s - i * 14 * s, y]); }
  const w = 46;
  const poly = [...pts.map(([px, py]) => [px - w / 2, py]), ...pts.slice().reverse().map(([px, py]) => [px + w / 2, py + 26])];
  g.save(); g.globalAlpha *= clamp(k);
  D.glow(g, x, (top + bot) / 2, 360, '#ffe2a0', .35 * Math.min(k, 1.4));
  g.fillStyle = goldGrad(g, x - 80, top, x + 80, bot, { sheen: .5 }); g.fill(toPath(poly, true));
  g.restore();
  gline(g, pts, { w: 3, glow: k, color: '#fff4d2', alpha: clamp(k) });
}
// ---------- the gong: gold rings from the man's chest, k 0..1 ----------
export function rings(g, x, y, k) {
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < 3; i++) { const q = clamp(k * 1.4 - i * .2); if (q <= 0 || q >= 1) continue;
    gline(g, arcPts(x, y, 80 + 460 * D.eo(q), 0, D.TAU, 90), { w: 3 * (1 - q) + .8, alpha: (1 - q) * .9, glow: .4 }); }
}
// ---------- the microphone: a deco ribbon mic on a stand, on the axis ----------
export function mic(g, x, y, { lit = 1 } = {}) {
  const head = y - 470;
  gline(g, [[x, y - 8], [x, head + 70]], { w: 6, sheen: .5 });
  g.beginPath(); g.ellipse(x, y - 6, 62, 14, 0, 0, D.TAU); g.fillStyle = goldGrad(g, x - 62, y - 20, x + 62, y + 8, { sheen: .5 }); g.fill();
  gline(g, arcPts(x, y - 6, 62, 0, Math.PI, 24, 14), { w: 1.4 });
  // yoke + capsule (a rounded slab with grille bars)
  gline(g, [[x - 44, head + 74], [x - 44, head + 40]], { w: 3 }); gline(g, [[x + 44, head + 74], [x + 44, head + 40]], { w: 3 }); gline(g, [[x - 44, head + 74], [x + 44, head + 74]], { w: 3 });
  const cap = new Path2D(); cap.roundRect(x - 34, head - 30, 68, 104, 30);
  const cg = g.createLinearGradient(x - 34, head, x + 34, head); cg.addColorStop(0, '#3b3026'); cg.addColorStop(.35, '#1a140e'); cg.addColorStop(1, '#070605'); g.fillStyle = cg; g.fill(cap);
  g.save(); g.clip(cap); for (let i = -4; i <= 4; i++) gline(g, [[x - 40, head + 22 + i * 10], [x + 40, head + 22 + i * 10]], { w: 1.2, alpha: .7 * lit }); g.restore();
  g.save(); g.lineWidth = 2.4; g.strokeStyle = goldGrad(g, x - 34, head - 30, x + 34, head + 74, { sheen: .3 }); g.stroke(cap); g.restore();
  D.sparkle(g, x - 18, head - 14, 14 * lit, { alpha: .9 * lit });
}
export { P };
