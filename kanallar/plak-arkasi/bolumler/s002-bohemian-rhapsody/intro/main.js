// Bohemian Rhapsody — intro page / cover (No. 002) · Art Deco
// The house before the curtain rises: a lacquer proscenium on the centre axis, the title carved into its
// entablature, a six-segment dial in the crown (six sections of the song; needle on 1, first bulb lit),
// a closed crimson curtain with light leaking through the seam.
import * as D from './deco.js';
const { C, clamp, lerp, seg, ss, eo, eio, back, mix, rgba, goldGrad, gline, toPath, arcPts } = D;

const W = 1080, H = 1920, CX = 540;
const cv = document.getElementById('c'), g = cv.getContext('2d');
const Q = new URLSearchParams(location.search);
const SIG = Q.get('sig') !== '0';

// ---------- palette (six-digit hex) ----------
const P = {
  ground: '#0d0b09', lacquer: '#060504', lacquerHi: '#1c1710', lacquerMid: '#110e0a',
  velvet: '#a8202b', velvetD: '#3a0810', velvetDD: '#1e0307', velvetL: '#e0504a',
  ivory: '#f2e8d5', warm: '#ffd88a', leak: '#fff1cf',
};

// ---------- layout ----------
const HUB = { x: CX, y: 640 };            // dial hub
const R_HOUSE = 244, R_TICK0 = 208, R_TICK1 = 226, R_SEG0 = 104, R_SEG1 = 192, R_BULB = 149;
const ENT = { x0: 118, x1: 962, y0: 726, y1: 1100 };      // entablature (title panel)
const OPEN = { x0: 152, x1: 928, y0: 1130, y1: 1620 };    // stage opening (curtain)
const PIL = 78;                                           // pilaster width
const FLOOR = 1620, LIP = 1672;
const TITLE = { l1: 'BOHEMIAN', l2: 'RHAPSODY', width: 784, size: 130, b1: 856, b2: 984 };
const SUB = { y: 1056 };
const HEADER = { text: 'PLAK ARKASI · No. 002', y: 290 };

const FT = { title: '"Cinzel"', sans: '"Archivo"' };
function setFont(px, weight, fam, stretch = 'normal') {
  g.font = `${weight} ${px}px ${fam}`;
  if ('fontStretch' in g) g.fontStretch = stretch;
}

// ---------- helpers ----------
const mirror = pts => pts.map(([x, y]) => [2 * CX - x, y]);
function fillPath(path, style, a = 1) { g.save(); g.globalAlpha *= a; g.fillStyle = style; g.fill(path); g.restore(); }
function vgrad(y0, y1, stops) { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function hgrad(x0, x1, stops) { const gr = g.createLinearGradient(x0, 0, x1, 0); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }

// left half of the proscenium silhouette, from the crown top to the floor (drawn on from the centre outwards)
function proscLeft() {
  const pts = [];
  for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 - Math.PI / 2 * i / 40; pts.push([HUB.x + Math.cos(a) * R_HOUSE, HUB.y + Math.sin(a) * R_HOUSE]); }
  const xh = HUB.x - R_HOUSE;
  pts.push([xh, 666], [xh - 62, 666], [xh - 62, 686], [xh - 124, 686], [xh - 124, 706], [OPEN.x0 - PIL, 706], [OPEN.x0 - PIL, LIP]);
  return pts;
}
function proscPath() {
  const L = proscLeft(), R = mirror(L).reverse();
  return toPath([...L, ...R], true);
}

// ---------- background ----------
function background(k) {
  g.fillStyle = vgrad(0, H, [[0, '#120f0b'], [.45, P.ground], [1, P.lacquer]]); g.fillRect(0, 0, W, H);
  // sunburst from the dial hub: alternate warm wedges + gold hairline rays (lifts the black, frames the crown)
  D.sunburst(g, HUB.x, HUB.y, { rays: 64, r0: 0, r1: 1500, mode: 'wedges', colorA: `rgba(201,162,75,${.055 * k})` });
  D.sunburst(g, HUB.x, HUB.y, { rays: 64, r0: R_HOUSE + 30, r1: lerp(R_HOUSE + 30, 1500, eo(k)), mode: 'lines', w: 2.2, alpha: .30 * k, sheen: .5 });
  D.glow(g, HUB.x, HUB.y - 60, 520, '#ffcf7a', .10 * k);
  // fade the rays out toward the very top so the header sits on calm lacquer
  g.fillStyle = vgrad(0, 420, [[0, 'rgba(8,6,5,.92)'], [.55, 'rgba(8,6,5,.55)'], [1, 'rgba(8,6,5,0)']]); g.fillRect(0, 0, W, 420);
}

// ---------- proscenium (lacquer volume + gold keylines) ----------
function proscenium(t) {
  const fillA = ss(seg(t, .25, 1.0)), lineP = eio(seg(t, .12, 1.1));
  const path = proscPath();
  // lacquer volume, airbrushed from the upper left
  if (fillA > 0) {
    g.save(); g.globalAlpha = fillA;
    const gr = g.createLinearGradient(80, 420, 1000, 1700); gr.addColorStop(0, '#221b12'); gr.addColorStop(.35, P.lacquerMid); gr.addColorStop(1, '#050403');
    g.fillStyle = gr; g.fill(path);
    // pilasters: rounded volume (light from the left), gold fluting
    for (const s of [-1, 1]) {
      const xa = s < 0 ? OPEN.x0 - PIL : OPEN.x1, xb = xa + PIL;
      g.fillStyle = hgrad(xa, xb, [[0, '#2a2116'], [.3, '#16110b'], [1, '#040302']]);
      g.fillRect(xa, ENT.y1 + 30, PIL, FLOOR - ENT.y1 - 30);
    }
    g.restore();
  }
  // outer keyline (double), drawn from the crown outward to the floor on both sides
  const L = proscLeft(), R = mirror(L);
  if (lineP > .002) for (const side of [L, R]) gline(g, side, { w: 3.2, part: lineP, double: 7, bb: [0, 400, W, 1700], sheen: .42, glow: .25 * (1 - fillA * .6) });
  return fillA;
}

function pilasterDetail(t) {
  const p = eio(seg(t, .5, 1.3)); if (p <= 0) return;
  for (const s of [-1, 1]) {
    const xa = s < 0 ? OPEN.x0 - PIL : OPEN.x1;
    const yTop = ENT.y1 + 82, yBot = FLOOR - 24;
    // capital: stepped block
    const cap = [[xa + 6, ENT.y1 + 34], [xa + PIL - 6, ENT.y1 + 34]];
    gline(g, cap, { w: 2, part: p, bb: [xa, 0, xa + PIL, H] });
    // three flutes, the middle one longest
    for (let i = 0; i < 3; i++) {
      const x = xa + PIL * (.28 + .22 * i), inset = i === 1 ? 0 : 26;
      gline(g, [[x, yTop + inset], [x, lerp(yTop + inset, yBot - inset, p)]], { w: 1.6, bb: [xa, yTop, xa + PIL, yBot], sheen: .3 + .1 * i });
    }
    // base: plinth step
    gline(g, [[xa + 4, FLOOR - 12], [xa + PIL - 4, FLOOR - 12]], { w: 2, part: p });
    // stepped capital (a small ziggurat under the entablature)
    for (let j = 0; j < 3; j++) { const ins = 8 + j * 12, y = ENT.y1 + 46 + j * 9; gline(g, [[xa + ins, y], [lerp(xa + ins, xa + PIL - ins, p), y]], { w: 1.4, bb: [xa, y - 4, xa + PIL, y + 4] }); }
  }
}

// ---------- the dial (six sections of the song) ----------
const SEGS = 6, A0 = Math.PI, A1 = Math.PI * 2, GAP = .028;
const segA = i => [lerp(A0, A1, i / SEGS) + GAP, lerp(A0, A1, (i + 1) / SEGS) - GAP];
function wedge(a0, a1, r0, r1) {
  const p = new Path2D(); p.arc(HUB.x, HUB.y, r1, a0, a1); p.arc(HUB.x, HUB.y, r0, a1, a0, true); p.closePath(); return p;
}
function bulbLevel(t, tI) {
  const x = t - tI; if (x < 0) return 0;
  if (x < .035) return 1.6 * x / .035;               // ignition overshoot
  return 1 + .6 * Math.exp(-(x - .035) / .055);     // settles in ~0.18 s
}
function dial(t) {
  const house = ss(seg(t, .05, .7));
  if (house <= 0) return;
  // housing: lacquer half-disc, airbrushed
  const hp = new Path2D(); hp.arc(HUB.x, HUB.y, R_HOUSE - 8, Math.PI, Math.PI * 2); hp.closePath();
  fillPath(hp, (() => { const gr = g.createRadialGradient(HUB.x - 60, HUB.y - 120, 10, HUB.x, HUB.y, R_HOUSE); gr.addColorStop(0, '#2a2117'); gr.addColorStop(1, '#070605'); return gr; })(), house);
  // tick ring
  const tk = eio(seg(t, .35, 1.2));
  for (let i = 0; i <= 36; i++) {
    const a = lerp(A0, A1, i / 36); if (i / 36 > tk + 1e-6) break;
    const big = i % 6 === 0, r0 = big ? R_TICK0 - 6 : R_TICK0;
    gline(g, [[HUB.x + Math.cos(a) * r0, HUB.y + Math.sin(a) * r0], [HUB.x + Math.cos(a) * R_TICK1, HUB.y + Math.sin(a) * R_TICK1]], { w: big ? 2.4 : 1.3, bb: [HUB.x - 250, HUB.y - 250, HUB.x + 250, HUB.y] });
  }
  gline(g, arcPts(HUB.x, HUB.y, R_TICK0 - 10, A0, A1, 64), { w: 1.4, part: tk, bb: [HUB.x - 250, HUB.y - 250, HUB.x + 250, HUB.y] });
  // base line of the dial
  gline(g, [[HUB.x - R_HOUSE, HUB.y], [HUB.x + R_HOUSE, HUB.y]].map(p => p), { w: 2.4, part: 1, alpha: house, bb: [HUB.x - 250, HUB.y - 10, HUB.x + 250, HUB.y + 10] });

  // six segments
  const sp = seg(t, 1.0, 1.7);
  const L1 = bulbLevel(t, 2.2), lit = clamp(L1);
  for (let i = 0; i < SEGS; i++) {
    const k = ss(seg(sp, i / SEGS * .6, i / SEGS * .6 + .4)); if (k <= 0) continue;
    const [a0, a1] = segA(i), path = wedge(a0, a1, R_SEG0, R_SEG1);
    const am = (a0 + a1) / 2;
    // lacquer segment, airbrushed from the upper left
    const gr = g.createLinearGradient(HUB.x - 160, HUB.y - 170, HUB.x + 160, HUB.y);
    gr.addColorStop(0, '#2b2218'); gr.addColorStop(1, '#0b0907');
    fillPath(path, gr, k);
    if (i === 0 && lit > 0) {
      // the lit section: warm amber glass, brightest round its bulb
      const bx0 = HUB.x + Math.cos(am) * R_BULB, by0 = HUB.y + Math.sin(am) * R_BULB;
      const rg = g.createRadialGradient(bx0, by0, 2, bx0, by0, 96);
      rg.addColorStop(0, '#fffbe8'); rg.addColorStop(.22, '#ffd77a'); rg.addColorStop(.6, '#d98f2e'); rg.addColorStop(1, '#6e3a0c');
      fillPath(path, rg, clamp(L1));
    }
    gline(g, wedgePts(a0, a1, R_SEG0, R_SEG1), { w: 2, closed: true, alpha: k, bb: [HUB.x - 180, HUB.y - 180, HUB.x + 180, HUB.y], sheen: .3 + i * .08 });
    // bulb: dark glass in a gold socket; the first one ignites
    const bx = HUB.x + Math.cos(am) * R_BULB, by = HUB.y + Math.sin(am) * R_BULB;
    g.save(); g.globalAlpha *= k;
    g.beginPath(); g.arc(bx, by, 16, 0, D.TAU); g.fillStyle = goldGrad(g, bx - 16, by - 16, bx + 16, by + 16, { sheen: .35 }); g.fill();
    g.beginPath(); g.arc(bx, by, 12.5, 0, D.TAU);
    const bg = g.createRadialGradient(bx - 3, by - 3, 1, bx, by, 11); bg.addColorStop(0, '#3a2d1c'); bg.addColorStop(1, '#0a0806');
    g.fillStyle = bg; g.fill();
    g.restore();
    if (i === 0 && L1 > 0) {
      D.glow(g, bx, by, 90 * Math.min(L1, 1.3), '#ffc65c', .55 * Math.min(L1, 1.4));
      g.save(); g.beginPath(); g.arc(bx, by, 12.5, 0, D.TAU);
      const cg = g.createRadialGradient(bx - 2, by - 2, 1, bx, by, 11); cg.addColorStop(0, '#ffffff'); cg.addColorStop(.5, '#fff4d2'); cg.addColorStop(1, '#ffc65c');
      g.globalAlpha = clamp(L1); g.fillStyle = cg; g.fill(); g.restore();
      if (L1 > 1.05) D.glow(g, bx, by, 200, '#fff0c8', .25 * (L1 - 1));
    }
  }
  // hub pad: a small lacquer fan with gold ribs
  const hk = ss(seg(t, 0, .35));
  const hub = new Path2D(); hub.arc(HUB.x, HUB.y, 66, Math.PI, 0); hub.closePath();
  fillPath(hub, (() => { const gr = g.createRadialGradient(HUB.x, HUB.y, 4, HUB.x, HUB.y, 66); gr.addColorStop(0, '#2a2016'); gr.addColorStop(1, '#070605'); return gr; })(), hk);
  if (house > .3) for (let i = 1; i < 12; i++) { const a = Math.PI + Math.PI * i / 12; gline(g, [[HUB.x + Math.cos(a) * 28, HUB.y + Math.sin(a) * 28], [HUB.x + Math.cos(a) * 58, HUB.y + Math.sin(a) * 58]], { w: 1, alpha: hk * .7 * ss(seg(house, .3, 1)), bb: [HUB.x - 70, HUB.y - 70, HUB.x + 70, HUB.y] }); }
  gline(g, arcPts(HUB.x, HUB.y, 66, Math.PI, Math.PI * 2, 40), { w: 2.2, alpha: hk, part: house, bb: [HUB.x - 70, HUB.y - 70, HUB.x + 70, HUB.y] });
  // needle: sweeps back from the end of the song to section one, mechanical with a small settle
  const nk = seg(t, 1.35, 1.5);
  if (nk > 0) {
    const aEnd = A1 - .1, aT = (segA(0)[0] + segA(0)[1]) / 2;
    const m = seg(t, 1.5, 2.1);
    const a = lerp(aEnd, aT, settle(m));
    const r = R_SEG0 - 4;
    const tip = [HUB.x + Math.cos(a) * r, HUB.y + Math.sin(a) * r];
    const nx = -Math.sin(a), ny = Math.cos(a);
    const tail = [HUB.x - Math.cos(a) * 22, HUB.y - Math.sin(a) * 22];
    const pts = [tip, [HUB.x + nx * 8, HUB.y + ny * 8], tail, [HUB.x - nx * 8, HUB.y - ny * 8]];
    g.save(); g.globalAlpha *= nk;
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fill(toPath(pts.map(([x, y]) => [x + 3, y + 4]), true));
    g.fillStyle = goldGrad(g, HUB.x - 100, HUB.y - 100, HUB.x + 100, HUB.y + 20, { sheen: .4 }); g.fill(toPath(pts, true));
    g.restore();
    gline(g, [...pts, pts[0]], { w: 1.2, alpha: nk, bb: [HUB.x - 100, HUB.y - 100, HUB.x + 100, HUB.y + 30] });
  }
  g.save(); g.globalAlpha *= hk;
  g.beginPath(); g.arc(HUB.x, HUB.y, 19, 0, D.TAU); g.fillStyle = goldGrad(g, HUB.x - 19, HUB.y - 19, HUB.x + 19, HUB.y + 19, { sheen: .3 }); g.fill();
  g.beginPath(); g.arc(HUB.x, HUB.y, 8, 0, D.TAU); g.fillStyle = '#2a1f12'; g.fill();
  g.restore();
}
// needle motion: firm ease-in-out to a small overshoot past section one, then settle (machinery)
function settle(m) {
  if (m <= 0) return 0; if (m >= 1) return 1;
  if (m < .72) return eio(m / .72) * 1.045;
  const k = (m - .72) / .28; return 1.045 - .045 * ss(k);
}
function wedgePts(a0, a1, r0, r1) {
  return [...arcPts(HUB.x, HUB.y, r1, a0, a1, 16), ...arcPts(HUB.x, HUB.y, r0, a1, a0, 10)];
}

// ---------- entablature + title (the name carved into the house) ----------
function notchRect(x0, y0, x1, y1, n) {
  return [[x0 + n, y0], [x1 - n, y0], [x1 - n, y0 + n], [x1, y0 + n], [x1, y1 - n], [x1 - n, y1 - n], [x1 - n, y1], [x0 + n, y1], [x0 + n, y1 - n], [x0, y1 - n], [x0, y0 + n], [x0 + n, y0 + n]];
}
function entablature(t) {
  const p = eio(seg(t, .2, .9)); if (p <= 0) return;
  const hw = (ENT.x1 - ENT.x0) / 2 * p;
  const x0 = CX - hw, x1 = CX + hw;
  const panel = notchRect(x0, ENT.y0, x1, ENT.y1, 16);
  fillPath(toPath(panel, true), vgrad(ENT.y0, ENT.y1, [[0, '#17120c'], [.5, '#050403'], [1, '#120e09']]));
  gline(g, panel, { w: 2.6, closed: true, bb: [ENT.x0, ENT.y0, ENT.x1, ENT.y1], sheen: .4 });
  const inner = notchRect(x0 + 12, ENT.y0 + 12, x1 - 12, ENT.y1 - 12, 10);
  gline(g, inner, { w: 1.2, closed: true, bb: [ENT.x0, ENT.y0, ENT.x1, ENT.y1], sheen: .55 });
}

let titleLayout = null;
function layoutTitle() {
  setFont(TITLE.size, 700, FT.title);
  const lines = [TITLE.l1, TITLE.l2].map(s => {
    const w = g.measureText(s).width; return { s, w };
  });
  const target = TITLE.width;
  const out = lines.map(({ s, w }) => {
    // scale-free justification: extra tracking so both lines are exactly `target` wide
    const n = s.length, track = (target - w) / (n - 1);
    const xs = []; for (let i = 0; i < n; i++) { setFont(TITLE.size, 700, FT.title); xs.push(g.measureText(s.slice(0, i)).width + i * track); }
    return { s, w, track, xs };
  });
  // cap height from the font
  setFont(TITLE.size, 700, FT.title);
  const m = g.measureText('H');
  return { lines: out, cap: m.actualBoundingBoxAscent };
}
function drawLine(L, baseline, cap, { alpha = 1, sheenX = null, rise = 0, clipH = 1 } = {}) {
  const x0 = CX - TITLE.width / 2;
  g.save();
  // reveal: a horizontal slot that opens from the line's centre
  const mid = baseline - cap / 2, hh = (cap / 2 + 14) * clipH;
  g.beginPath(); g.rect(0, mid - hh, W, hh * 2); g.clip();
  g.translate(0, rise);
  g.globalAlpha *= alpha;
  setFont(TITLE.size, 700, FT.title); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const each = fn => L.s.split('').forEach((ch, i) => fn(ch, x0 + L.xs[i]));
  // engraved shadow
  g.fillStyle = 'rgba(0,0,0,.75)'; each((ch, x) => g.fillText(ch, x + 3, baseline + 4));
  // dark gold engraving edge
  g.strokeStyle = C.gold0; g.lineWidth = 3.2; g.lineJoin = 'round'; each((ch, x) => g.strokeText(ch, x, baseline));
  // hairline highlight (upper-left bevel)
  g.fillStyle = 'rgba(255,244,210,.85)'; each((ch, x) => g.fillText(ch, x - 1.3, baseline - 1.3));
  // banded metal fill
  const gr = g.createLinearGradient(0, baseline - cap - 4, 0, baseline + 4);
  gr.addColorStop(0, '#f6dc94'); gr.addColorStop(.22, '#e7c46e'); gr.addColorStop(.48, '#9c7631'); gr.addColorStop(.56, '#c9a24b'); gr.addColorStop(.78, '#f3d98b'); gr.addColorStop(1, '#a8823a');
  g.fillStyle = gr; each((ch, x) => g.fillText(ch, x, baseline));
  // sheen sweep: a narrow bright band crossing on a diagonal
  if (sheenX !== null) {
    const sx = sheenX, sg = g.createLinearGradient(sx - 120, baseline - cap, sx + 120, baseline);
    sg.addColorStop(0, 'rgba(255,250,232,0)'); sg.addColorStop(.5, 'rgba(255,250,232,.85)'); sg.addColorStop(1, 'rgba(255,250,232,0)');
    g.fillStyle = sg; each((ch, x) => g.fillText(ch, x, baseline));
  }
  g.restore();
}
function title(t) {
  if (!titleLayout) titleLayout = layoutTitle();
  const { lines, cap } = titleLayout;
  const sweep = seg(t, 2.6, 3.4);
  const sheenX = sweep > 0 && sweep < 1 ? lerp(CX - 640, CX + 640, eio(sweep)) : null;
  [[lines[0], TITLE.b1, .3], [lines[1], TITLE.b2, .42]].forEach(([L, b, t0], j) => {
    const k = seg(t, t0, t0 + .55); if (k <= 0) return;
    const o = eio(k);
    // centre hairline that the letters rise out of
    if (k < 1) gline(g, [[CX - TITLE.width / 2 * eo(seg(t, t0 - .15, t0 + .25)), b - cap / 2], [CX + TITLE.width / 2 * eo(seg(t, t0 - .15, t0 + .25)), b - cap / 2]], { w: 1.6, alpha: 1 - o, glow: .6 });
    drawLine(L, b, cap, { clipH: o, rise: (1 - o) * cap * .35, sheenX: sheenX === null ? null : sheenX + j * 90 });
  });
}

function subline(t) {
  const k = ss(seg(t, .95, 1.5)); if (k <= 0) return;
  setFont(40, 600, FT.sans, 'expanded');
  const track = 14;
  const tw = s => { let w = g.measureText(s).width; return w + (s.length - 1) * track; };
  const left = 'QUEEN', right = '1975', gap = 64;
  const wl = tw(left), wr = tw(right);
  const y = SUB.y;
  g.save(); g.globalAlpha *= k; g.textBaseline = 'alphabetic';
  const drawT = (s, x) => { let xx = x; for (const ch of s) { g.fillStyle = 'rgba(0,0,0,.7)'; g.fillText(ch, xx + 2, y + 3); g.fillStyle = goldGrad(g, x, y - 32, x + 200, y, { sheen: .45 }); g.fillText(ch, xx, y); xx += g.measureText(ch).width + track; } };
  drawT(left, CX - gap / 2 - wl);
  drawT(right, CX + gap / 2);
  g.restore();
  // diamond on the axis
  const dy = y - 15, r = 9;
  g.save(); g.globalAlpha *= k; D.drawShape(g, [[CX, dy - r], [CX + r, dy], [CX, dy + r], [CX - r, dy]], { lw: 1.4 }); g.restore();
  // short rules out to the panel
  const rl = 38 * k;
  gline(g, [[CX - gap / 2 - wl - 26, dy], [CX - gap / 2 - wl - 26 - rl, dy]], { w: 1.4, alpha: k });
  gline(g, [[CX + gap / 2 + wr + 26, dy], [CX + gap / 2 + wr + 26 + rl, dy]], { w: 1.4, alpha: k });
  return { y, x0: CX - gap / 2 - wl, x1: CX + gap / 2 + wr };
}

// ---------- pelmet + curtain ----------
function curtain(t) {
  const up = ss(seg(t, .25, 1.4));          // house lights coming up
  const { x0, x1, y0, y1 } = OPEN;
  const hemY = y1 - 58;
  const vis = ss(seg(t, .15, .7));           // the stage box itself fades in from the ground (no black slab at t = 0)
  if (vis <= 0) return;
  g.save(); g.globalAlpha = vis;
  g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
  g.fillStyle = P.velvetDD; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  // pleats: each leaf has its own folds; light from the upper left, the seam glows
  for (const leaf of [0, 1]) {
    const a = leaf ? CX : x0, b = leaf ? x1 : CX, n = 7;
    const edges = [a]; for (let i = 1; i < n; i++) edges.push(lerp(a, b, i / n) + (D.hash(i * 3.7 + leaf * 11) - .5) * 14); edges.push(b);
    for (let i = 0; i < n; i++) {
      const pa = edges[i], pb = edges[i + 1], wv = pb - pa;
      // global light: brighter toward upper-left, a touch warmer near the seam
      const posL = (pa + wv / 2 - x0) / (x1 - x0);
      const lightK = lerp(1.0, .62, posL) ;
      const base = mix(P.velvetD, P.velvet, lightK), hi = mix(P.velvet, P.velvetL, lightK * .55);
      const gr = hgrad(pa, pb, [[0, P.velvetDD], [.14, mix(P.velvetD, base, .6)], [.36, hi], [.6, base], [.86, P.velvetD], [1, P.velvetDD]]);
      // each fold bulges a little at the hem (volume cue)
      const path = new Path2D(); path.moveTo(pa, y0); path.lineTo(pb, y0); path.lineTo(pb, hemY); path.quadraticCurveTo((pa + pb) / 2, hemY + 16, pa, hemY); path.closePath();
      g.fillStyle = gr; g.fill(path);
      // hem band follows the bulge
      const hem = new Path2D(); hem.moveTo(pa, hemY - 2); hem.quadraticCurveTo((pa + pb) / 2, hemY + 14, pb, hemY - 2); hem.lineTo(pb, hemY - 22); hem.quadraticCurveTo((pa + pb) / 2, hemY - 6, pa, hemY - 22); hem.closePath();
      g.fillStyle = goldGrad(g, pa, hemY - 22, pb, hemY + 10, { sheen: .3 + .4 * (1 - posL) }); g.fill(hem);
      g.strokeStyle = 'rgba(40,20,5,.8)'; g.lineWidth = 1.2; g.stroke(hem);
      // fringe below the hem
      for (let x = pa + 3; x < pb - 2; x += 5) {
        const u = (x - pa) / wv, yy = hemY + 2 + 16 * 4 * u * (1 - u) * .5;
        g.strokeStyle = mix('#8a6a2a', '#e8c873', (1 - posL) * .7); g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(x, yy + 4); g.lineTo(x, yy + 22); g.stroke();
      }
    }
    // fold valleys: hard dark edges
    for (let i = 1; i < n; i++) { g.fillStyle = 'rgba(16,1,4,.85)'; g.fillRect(edges[i] - 1.5, y0, 3, hemY - y0 + 6); }
  }
  // shadow under the pelmet, darker hem zone, falloff to the right (light from upper left)
  g.fillStyle = vgrad(y0, y0 + 170, [[0, 'rgba(5,1,2,.85)'], [1, 'rgba(5,1,2,0)']]); g.fillRect(x0, y0, x1 - x0, 170);
  g.fillStyle = vgrad(y1 - 280, y1, [[0, 'rgba(5,1,2,0)'], [1, 'rgba(5,1,2,.55)']]); g.fillRect(x0, y1 - 280, x1 - x0, 280);
  g.fillStyle = hgrad(x0, x1, [[0, 'rgba(0,0,0,0)'], [.5, 'rgba(0,0,0,.08)'], [1, 'rgba(0,0,0,.35)']]); g.fillRect(x0, y0, x1 - x0, y1 - y0);
  // house lights: whole curtain dark before the lights come up
  g.fillStyle = `rgba(4,2,2,${1 - up * .98})`; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.restore();
  // stage floor below the hem
  g.save(); g.globalAlpha = vis;
  g.fillStyle = vgrad(y1 - 18, LIP, [[0, '#0c0907'], [1, '#050403']]); g.fillRect(x0 - PIL, y1 - 18, x1 - x0 + 2 * PIL, LIP - y1 + 18);
  g.restore();
}
// light leaking through the closed seam: the leaves part a hair at the floor, the show is behind them
function seam(t) {
  const L = ss(seg(t, 2.3, 3.1)), base = ss(seg(t, .5, 1.2)) * .22;
  const k = Math.max(L, base);
  const { y0, y1 } = OPEN, top = y0 + 60;
  const wB = 7;                          // half-width of the gap at the floor
  const gap = [[CX, top], [CX + 1, top + 200], [CX + wB, y1], [CX - wB, y1], [CX - 1, top + 200]];
  g.save(); g.globalCompositeOperation = 'lighter';
  // soft spill on the velvet either side of the seam, strongest low
  const spill = g.createRadialGradient(CX, y1 - 40, 10, CX, y1 - 160, 420);
  spill.addColorStop(0, `rgba(255,190,110,${.42 * k})`); spill.addColorStop(.5, `rgba(255,170,90,${.12 * k})`); spill.addColorStop(1, 'rgba(255,170,90,0)');
  g.beginPath(); g.rect(OPEN.x0, y0, OPEN.x1 - OPEN.x0, y1 - y0); g.clip();
  g.save(); g.translate(CX, 0); g.scale(.45, 1); g.translate(-CX, 0); g.fillStyle = spill; g.fillRect(CX - 1000, y0, 2000, y1 - y0); g.restore();
  // the gap itself: ivory light, brighter toward the stage
  g.fillStyle = vgrad(top, y1, [[0, 'rgba(255,241,207,0)'], [.45, `rgba(255,236,196,${.38 * k})`], [1, `rgba(255,248,230,${.9 * k})`]]);
  g.fill(toPath(gap, true));
  g.restore();
  // the leaves' inner edges catch the light (gold rims)
  for (const s of [-1, 1]) gline(g, [[CX + s * 1.5, top - 30], [CX + s * 2, top + 200], [CX + s * (wB + 1.5), y1 - 4]], { w: 1.3, alpha: (.3 + .6 * k) * ss(seg(t, .4, 1.2)), bb: [CX - 10, y0, CX + 10, y1] });
  // light pooling on the stage floor in front of the seam
  g.save(); g.globalCompositeOperation = 'lighter';
  g.translate(CX, y1 + 8); g.scale(1, .14);
  const pool = g.createRadialGradient(0, 0, 0, 0, 0, 380); pool.addColorStop(0, `rgba(255,224,170,${.75 * k})`); pool.addColorStop(.35, `rgba(255,190,110,${.22 * k})`); pool.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = pool; g.fillRect(-380, -380, 760, 760);
  g.restore();
}
function pelmet(t) {
  const p = eio(seg(t, .3, 1.0)); if (p <= 0) return;
  const { x0, x1 } = OPEN, y0 = ENT.y1 + 8, yb = OPEN.y0 + 14;
  // a lacquer valance whose lower edge steps down toward the axis (ziggurat), drawn from the axis outward
  const hw = (x1 - x0) / 2 * p;
  const steps = [[0, yb + 54], [56, yb + 36], [128, yb + 18], [220, yb]];
  const prof = [];
  for (let i = 0; i < steps.length; i++) {
    const [d, y] = steps[i], dn = i + 1 < steps.length ? steps[i + 1][0] : hw;
    if (d > hw) break;
    prof.push([CX - d, y], [CX - Math.min(dn, hw), y]);
  }
  const lowL = prof.slice().reverse(), lowR = mirror(prof);
  const outline = [[CX - hw, y0], [CX + hw, y0], ...lowR.slice().reverse(), ...prof];
  fillPath(toPath(outline, true), vgrad(y0, yb + 54, [[0, '#1a140d'], [1, '#080605']]));
  gline(g, [[CX - hw, y0], [CX + hw, y0]], { w: 2, bb: [x0, y0, x1, yb] });
  gline(g, [...lowL, ...lowR.slice(1)], { w: 2.4, double: 5, bb: [x0, y0, x1, yb + 60] });
}

// ---------- floor & footlight edge ----------
function floor(t) {
  const p = eio(seg(t, .1, 1.0)); if (p <= 0) return;
  const hw = (OPEN.x1 - OPEN.x0 + 2 * PIL) / 2 * p;
  gline(g, [[CX - hw, FLOOR], [CX + hw, FLOOR]], { w: 2.6, bb: [0, FLOOR - 10, W, FLOOR + 10], sheen: .5 });
  gline(g, [[CX - hw - 10, LIP], [CX + hw + 10, LIP]], { w: 3, double: 6, bb: [0, LIP - 10, W, LIP + 10], sheen: .45 });
  // footlight hoods along the apron: dark for now (counted light comes later)
  const n = 9;
  for (let i = 0; i < n; i++) {
    const x = lerp(214, 866, i / (n - 1)), y = LIP - 8, r = 13, k = ss(seg(p, i / n * .5, i / n * .5 + .5));
    if (k <= 0) continue;
    const hp = new Path2D(); hp.arc(x, y, r, Math.PI, 0); hp.closePath();
    fillPath(hp, '#0b0907', k);
    gline(g, arcPts(x, y, r, Math.PI, Math.PI * 2, 14), { w: 1.6, alpha: k, bb: [x - r, y - r, x + r, y] });
  }
}
// the lacquer pit floor mirrors the stage (a dim, fading reflection)
function reflection(t) {
  const k = ss(seg(t, .4, 1.4)); if (k <= 0) return;
  const top = LIP + 12, hgt = H - top;
  g.fillStyle = vgrad(top, H, [[0, '#0b0907'], [1, '#040302']]); g.fillRect(0, top, W, hgt);
  g.save(); g.globalAlpha = .16 * k;
  g.translate(0, top * 2); g.scale(1, -1);
  g.drawImage(cv, 0, top - hgt, W, hgt, 0, top - hgt, W, hgt);
  g.restore();
  g.fillStyle = vgrad(top, H, [[0, 'rgba(6,5,4,.1)'], [.45, 'rgba(6,5,4,.7)'], [1, 'rgba(6,5,4,.97)']]); g.fillRect(0, top, W, hgt);
  gline(g, [[60, top + 2], [W - 60, top + 2]], { w: 1, alpha: .35 * k });
}

// ---------- series header ----------
function header(t) {
  if (!SIG) return null;
  const k = ss(seg(t, .6, 1.15)); if (k <= 0) return null;
  const size = 26, track = lerp(12, 5, eo(k));
  setFont(size, 500, FT.sans, 'expanded');
  const s = HEADER.text;
  let w = 0; for (const ch of s) w += g.measureText(ch).width; w += (s.length - 1) * track;
  const x0 = CX - w / 2, y = HEADER.y + size * .36;
  g.save(); g.globalAlpha *= k; g.textBaseline = 'alphabetic';
  let x = x0;
  for (const ch of s) { g.fillStyle = 'rgba(0,0,0,.7)'; g.fillText(ch, x + 1.5, y + 2); g.fillStyle = goldGrad(g, x0, y - size, x0 + w, y, { sheen: .5 }); g.fillText(ch, x, y); x += g.measureText(ch).width + track; }
  g.restore();
  // stepped rules either side, inside x 60–940 and symmetric about the axis
  const gapX = 26, end = 400 - 6;
  const xl = x0 - gapX, xr = x0 + w + gapX;
  if (xl > CX - end + 20) {
    for (const [xa, xb, s] of [[xl, CX - end, -1], [xr, CX + end, 1]]) {
      gline(g, [[xa, HEADER.y], [xb, HEADER.y]], { w: 1.4, alpha: k, bb: [60, HEADER.y - 4, 940, HEADER.y + 4] });
      gline(g, [[xa + s * 8, HEADER.y - 7], [lerp(xa, xb, .55), HEADER.y - 7]], { w: 1, alpha: k * .8 });
      gline(g, [[xa + s * 8, HEADER.y + 7], [lerp(xa, xb, .55), HEADER.y + 7]], { w: 1, alpha: k * .8 });
    }
  }
  gline(g, [[CX - 120, HEADER.y + 34], [CX + 120, HEADER.y + 34]], { w: 1.2, alpha: k * .7, part: 1 });
  return { x0, x1: x0 + w, y0: y - size, y1: y + 6 };
}

// ---------- axis: the first gesture — a gold point at the hub drops a hairline to the stage ----------
function axisLine(t, part) {
  const k = seg(t, 0, .5); if (t > 1.3) return;
  const a = 1 - seg(t, .9, 1.3);
  if (part === 'line') { if (k <= 0) return; gline(g, [[HUB.x, HUB.y], [HUB.x, lerp(HUB.y, FLOOR, eio(k))]], { w: 1.8, glow: .8, alpha: a }); return; }
  D.glow(g, HUB.x, HUB.y, 80 + 260 * (1 - k), '#ffcf7a', .45 * a);
  D.sparkle(g, HUB.x, HUB.y, 30 * (1 - seg(t, .3, 1.1)) + 6, { alpha: a });
}

// ---------- frame ----------
let lastTexts = [];
function render(t) {
  t = clamp(+t || 0, 0, window.DUR);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const bgk = ss(seg(t, 0, 1.2)) * .85 + .15;
  background(bgk);
  proscenium(t);
  curtain(t);
  seam(t);
  pelmet(t);
  floor(t);
  pilasterDetail(t);
  axisLine(t, 'line');
  entablature(t);
  title(t);
  const sub = subline(t);
  dial(t);
  axisLine(t, 'spark');
  const hd = header(t);
  reflection(t);
  D.vignette(g, W, H, .35);
  // texts visible at t (for readcheck)
  const out = [];
  if (hd) out.push({ id: 'header', text: HEADER.text, x0: hd.x0, y0: hd.y0, x1: hd.x1, y1: hd.y1 });
  if (titleLayout && t >= .3) out.push({ id: 'title1', text: TITLE.l1, x0: CX - 400, y0: TITLE.b1 - titleLayout.cap, x1: CX + 400, y1: TITLE.b1 });
  if (titleLayout && t >= .42) out.push({ id: 'title2', text: TITLE.l2, x0: CX - 400, y0: TITLE.b2 - titleLayout.cap, x1: CX + 400, y1: TITLE.b2 });
  if (sub) { out.push({ id: 'artist', text: 'QUEEN', x0: sub.x0, y0: sub.y - 30, x1: CX - 32, y1: sub.y }); out.push({ id: 'year', text: '1975', x0: CX + 32, y0: sub.y - 30, x1: sub.x1, y1: sub.y }); }
  lastTexts = out;
}

window.DUR = 4;
window.EV = [];
window.TEXTS = t => { render(t); return lastTexts; };
window.render = render;

(async () => {
  const want = ['700 132px "Cinzel"', '500 26px "Archivo"', '600 40px "Archivo"'];
  await Promise.all(want.map(f => document.fonts.load(f, 'ŞİÂĞ BOHEMIAN 1975')));
  await document.fonts.ready;
  const ok = want.every(f => document.fonts.check(f, 'ŞİÂ'));
  if (!ok) throw new Error('fonts failed to load: ' + want.filter(f => !document.fonts.check(f)).join(', '));
  titleLayout = layoutTitle();
  render(window.DUR);
  window.READY = true;
})();
