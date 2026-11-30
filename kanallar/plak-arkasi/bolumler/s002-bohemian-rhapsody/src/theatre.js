// theatre.js · the opera house front (the intro poster, re-composed for the fixed text block of v7).
// Ported from intro/main.js (approved poster): same devices, same drawing manner; layout compressed so every key element sits in
// y 264–1386 (2026-11-17: the narration block moved down to y 1400–1680 after the Instagram preview; the crown, the carved name and
// QUEEN · 1975 moved up 86 px and the stage opening grew from 292 to 542 px tall — the curtain is the picture's main field again, as
// on the intro poster; the series künye sits inside the block, nothing above). Everything here is drawn in WORLD coordinates; at the cover
// framing world = screen. film.js sets the camera transform before calling these. No time is read here: the film passes states.
import * as D from './deco.js';
const { C, clamp, lerp, mix, goldGrad, gline, toPath, arcPts, ss, eio, eo } = D;

export const W = 1080, H = 1920, CX = 540;
export const P = {
  ground: '#0d0b09', lacquer: '#060504', lacquerMid: '#110e0a',
  velvet: '#a8202b', velvetD: '#3a0810', velvetDD: '#1e0307', velvetL: '#e0504a',
  ivory: '#f2e8d5', warm: '#ffd88a', leak: '#fff1cf', amber: '#ffc65c',
};
// ---------- layout (world) ----------
export const HUB = { x: CX, y: 470 };                                   // crown dial hub (top of the dial: y 264)
export const R = { house: 206, tick0: 176, tick1: 191, seg0: 88, seg1: 162, bulb: 126, socket: 14 };
export const ENT = { x0: 118, x1: 962, y0: 540, y1: 810 };              // entablature (the carved name)
export const OPEN = { x0: 152, x1: 928, y0: 818, y1: 1360 };            // stage opening; the curtain hangs here
export const PIL = 78, FLOOR = 1360, LIP = 1386;
export const TITLE = { l1: 'BOHEMIAN', l2: 'RHAPSODY', width: 764, size: 108, b1: 642, b2: 740 };
export const SUB = { y: 786, size: 34, track: 13, gap: 60 };
export const FOOT = { n: 9, x0: 214, x1: 866, y: LIP - 6, r: 11 };      // nine footlight hoods on the apron
export const PELMET_LOW = OPEN.y0 + 10 + 30;                             // the stepped valance's lowest point (on the axis)
const FT = { title: '"Cinzel"', sans: '"Archivo"' };
export function setFont(g, px, weight, fam, stretch = 'normal') { g.font = `${weight} ${px}px ${fam}`; if ('fontStretch' in g) g.fontStretch = stretch; }

const mirror = pts => pts.map(([x, y]) => [2 * CX - x, y]);
const fillPath = (g, path, style, a = 1) => { g.save(); g.globalAlpha *= a; g.fillStyle = style; g.fill(path); g.restore(); };
const vgrad = (g, y0, y1, stops) => { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
const hgrad = (g, x0, x1, stops) => { const gr = g.createLinearGradient(x0, 0, x1, 0); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };

// ---------- ground: lacquer + sunburst from the dial hub (rays calm down toward the header and stop above the block) ----------
export function background(g, k = 1, rot = 0) {
  rot %= 2 * D.TAU / 64;   // two ray steps: the turning rays repeat seamlessly (long/short rays alternate)
  g.fillStyle = vgrad(g, 0, H, [[0, '#120f0b'], [.45, P.ground], [1, P.lacquer]]); g.fillRect(-W, -H, 3 * W, 3 * H);
  D.sunburst(g, HUB.x, HUB.y, { rays: 64, r0: 0, r1: 1600, mode: 'wedges', colorA: `rgba(201,162,75,${.06 * k})`, rot });
  D.sunburst(g, HUB.x, HUB.y, { rays: 64, r0: R.house + 26, r1: 1600, mode: 'lines', w: 2.2, alpha: .30 * k, sheen: .5, rot });
  D.glow(g, HUB.x, HUB.y - 50, 480, '#ffcf7a', .10 * k);
}
// the calm foot: from the stage lip down, flat lacquer (G4: nothing bright or cut below the block)
export function calmFoot(g) {
  g.fillStyle = vgrad(g, LIP + 6, LIP + 90, [[0, 'rgba(9,7,6,0)'], [1, 'rgba(9,7,6,1)']]); g.fillRect(-W, LIP + 6, 3 * W, 84);
  g.fillStyle = '#090706'; g.fillRect(-W, LIP + 90, 3 * W, 3 * H);
}

// ---------- proscenium ----------
function proscLeft() {
  const pts = [];
  for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 - Math.PI / 2 * i / 40; pts.push([HUB.x + Math.cos(a) * R.house, HUB.y + Math.sin(a) * R.house]); }
  const xh = HUB.x - R.house, y = HUB.y;
  pts.push([xh, y + 22], [xh - 62, y + 22], [xh - 62, y + 40], [xh - 124, y + 40], [xh - 124, y + 58], [OPEN.x0 - PIL, y + 58], [OPEN.x0 - PIL, LIP]);
  return pts;
}
export function proscenium(g) {
  const L = proscLeft(), path = toPath([...L, ...mirror(L).reverse()], true);
  // the opening is a hole: the stage behind it is drawn first by the caller
  const hole = new Path2D(path); hole.rect(OPEN.x0, OPEN.y0 - 2, OPEN.x1 - OPEN.x0, FLOOR - OPEN.y0 + 2);
  const gr = g.createLinearGradient(80, 274, 1000, 1400); gr.addColorStop(0, '#221b12'); gr.addColorStop(.35, P.lacquerMid); gr.addColorStop(1, '#050403');
  g.save(); g.fillStyle = gr; g.fill(hole, 'evenodd');
  for (const s of [-1, 1]) {
    const xa = s < 0 ? OPEN.x0 - PIL : OPEN.x1;
    g.fillStyle = hgrad(g, xa, xa + PIL, [[0, '#2a2116'], [.3, '#16110b'], [1, '#040302']]);
    g.fillRect(xa, ENT.y1 + 20, PIL, FLOOR - ENT.y1 - 20);
  }
  // apron (stage lip) in front of the opening
  g.fillStyle = vgrad(g, FLOOR, LIP, [[0, '#0c0907'], [1, '#050403']]); g.fillRect(OPEN.x0 - PIL, FLOOR, OPEN.x1 - OPEN.x0 + 2 * PIL, LIP - FLOOR);
  g.restore();
  for (const side of [L, mirror(L)]) gline(g, side, { w: 3.2, double: 7, bb: [0, 254, W, 1400], sheen: .42 });
  // pilaster detail: stepped capital, three flutes, plinth
  for (const s of [-1, 1]) {
    const xa = s < 0 ? OPEN.x0 - PIL : OPEN.x1, yTop = ENT.y1 + 62, yBot = FLOOR - 18;
    gline(g, [[xa + 6, ENT.y1 + 24], [xa + PIL - 6, ENT.y1 + 24]], { w: 2, bb: [xa, 0, xa + PIL, H] });
    for (let j = 0; j < 3; j++) { const ins = 8 + j * 12, y = ENT.y1 + 34 + j * 8; gline(g, [[xa + ins, y], [xa + PIL - ins, y]], { w: 1.4, bb: [xa, y - 4, xa + PIL, y + 4] }); }
    for (let i = 0; i < 3; i++) { const x = xa + PIL * (.28 + .22 * i), inset = i === 1 ? 0 : 20; gline(g, [[x, yTop + inset], [x, yBot - inset]], { w: 1.6, bb: [xa, yTop, xa + PIL, yBot], sheen: .3 + .1 * i }); }
    gline(g, [[xa + 4, FLOOR - 10], [xa + PIL - 4, FLOOR - 10]], { w: 2 });
  }
  const hw = (OPEN.x1 - OPEN.x0 + 2 * PIL) / 2;
  gline(g, [[CX - hw, FLOOR], [CX + hw, FLOOR]], { w: 2.6, bb: [0, FLOOR - 10, W, FLOOR + 10], sheen: .5 });
  gline(g, [[CX - hw - 10, LIP], [CX + hw + 10, LIP]], { w: 3, double: 6, bb: [0, LIP - 10, W, LIP + 10], sheen: .45 });
}

// ---------- footlights: nine hoods; lit = level per light (0 dark, 1 lit, >1 ignition flash) ----------
export function footlights(g, lit) {
  for (let i = 0; i < FOOT.n; i++) {
    const x = lerp(FOOT.x0, FOOT.x1, i / (FOOT.n - 1)), y = FOOT.y, r = FOOT.r, L = lit ? lit[i] || 0 : 0;
    if (L > 0) {   // warm uplight fanning onto the curtain hem
      g.save(); g.globalCompositeOperation = 'lighter';
      const up = g.createRadialGradient(x, y - 4, 2, x, y - 70, 150);
      up.addColorStop(0, `rgba(255,214,140,${.55 * Math.min(L, 1.4)})`); up.addColorStop(.4, `rgba(255,170,90,${.16 * Math.min(L, 1.4)})`); up.addColorStop(1, 'rgba(255,170,90,0)');
      g.fillStyle = up; g.beginPath(); g.moveTo(x - 8, y); g.lineTo(x - 70, y - 210); g.lineTo(x + 70, y - 210); g.lineTo(x + 8, y); g.closePath(); g.fill();
      g.restore();
    }
    const hp = new Path2D(); hp.arc(x, y, r, Math.PI, 0); hp.closePath();
    fillPath(g, hp, L > 0 ? goldGrad(g, x - r, y - r, x + r, y, { sheen: .4 }) : '#0b0907');
    if (L > 0) { g.save(); g.beginPath(); g.arc(x, y - 1, r - 3, Math.PI, 0); g.closePath(); g.fillStyle = mix('#ffc65c', '#fffaf0', clamp(L - .4)); g.globalAlpha = clamp(L); g.fill(); g.restore(); D.glow(g, x, y - 4, 40 * Math.min(L, 1.5), '#ffc65c', .5 * Math.min(L, 1.5)); }
    gline(g, arcPts(x, y, r, Math.PI, Math.PI * 2, 14), { w: 1.6, bb: [x - r, y - r, x + r, y] });
  }
}

// ---------- the crown dial (six sections of the song) ----------
export const SEGS = 6;
const A0 = Math.PI, A1 = Math.PI * 2, GAP = .028;
export const segA = i => [lerp(A0, A1, i / SEGS) + GAP, lerp(A0, A1, (i + 1) / SEGS) - GAP];
export const segMid = i => (segA(i)[0] + segA(i)[1]) / 2;
const wedge = (cx, cy, a0, a1, r0, r1) => { const p = new Path2D(); p.arc(cx, cy, r1, a0, a1); p.arc(cx, cy, r0, a1, a0, true); p.closePath(); return p; };
const wedgePts = (cx, cy, a0, a1, r0, r1) => [...arcPts(cx, cy, r1, a0, a1, 16), ...arcPts(cx, cy, r0, a1, a0, 10)];
export function bulbLevel(x) { if (x <= 0) return 0; if (x < .035) return 1.6 * x / .035; return 1 + .6 * Math.exp(-(x - .035) / .055); }   // ignition overshoot, settles in ~0.18 s

// one lit segment (amber glass + bulb), shared by the crown dial and the stage backdrop fan
export function litSegment(g, cx, cy, i, r0, r1, rb, L, sock) {
  const [a0, a1] = segA(i), am = (a0 + a1) / 2, path = wedge(cx, cy, a0, a1, r0, r1);
  const bx = cx + Math.cos(am) * rb, by = cy + Math.sin(am) * rb, k = (r1 - r0) / 74;
  if (L > 0) {
    const rg = g.createRadialGradient(bx, by, 2, bx, by, 88 * k);
    rg.addColorStop(0, '#fffbe8'); rg.addColorStop(.22, '#ffd77a'); rg.addColorStop(.6, '#d98f2e'); rg.addColorStop(1, '#6e3a0c');
    fillPath(g, path, rg, clamp(L));
  }
  g.save(); g.beginPath(); g.arc(bx, by, sock, 0, D.TAU); g.fillStyle = goldGrad(g, bx - sock, by - sock, bx + sock, by + sock, { sheen: .35 }); g.fill();
  g.beginPath(); g.arc(bx, by, sock * .78, 0, D.TAU);
  const bg = g.createRadialGradient(bx - 3, by - 3, 1, bx, by, sock * .7); bg.addColorStop(0, '#3a2d1c'); bg.addColorStop(1, '#0a0806'); g.fillStyle = bg; g.fill(); g.restore();
  if (L > 0) {
    D.glow(g, bx, by, sock * 6 * Math.min(L, 1.3), '#ffc65c', .55 * Math.min(L, 1.4));
    g.save(); g.beginPath(); g.arc(bx, by, sock * .78, 0, D.TAU);
    const cg = g.createRadialGradient(bx - 2, by - 2, 1, bx, by, sock * .7); cg.addColorStop(0, '#ffffff'); cg.addColorStop(.5, '#fff4d2'); cg.addColorStop(1, '#ffc65c');
    g.globalAlpha = clamp(L); g.fillStyle = cg; g.fill(); g.restore();
    if (L > 1.05) D.glow(g, bx, by, sock * 13, '#fff0c8', .25 * (L - 1));
  }
}
// state: { lit: [6 levels], needle: continuous segment index (0 = section one; may be fractional while it moves) }
export function dial(g, st) {
  const cx = HUB.x, cy = HUB.y, bb = [cx - 230, cy - 230, cx + 230, cy];
  const hp = new Path2D(); hp.arc(cx, cy, R.house - 8, Math.PI, Math.PI * 2); hp.closePath();
  const hg = g.createRadialGradient(cx - 50, cy - 100, 10, cx, cy, R.house); hg.addColorStop(0, '#2a2117'); hg.addColorStop(1, '#070605'); fillPath(g, hp, hg);
  for (let i = 0; i <= 36; i++) {
    const a = lerp(A0, A1, i / 36), big = i % 6 === 0, r0 = big ? R.tick0 - 6 : R.tick0;
    gline(g, [[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], [cx + Math.cos(a) * R.tick1, cy + Math.sin(a) * R.tick1]], { w: big ? 2.4 : 1.3, bb });
  }
  gline(g, arcPts(cx, cy, R.tick0 - 10, A0, A1, 64), { w: 1.4, bb });
  gline(g, [[cx - R.house, cy], [cx + R.house, cy]], { w: 2.4, bb: [cx - 230, cy - 10, cx + 230, cy + 10] });
  for (let i = 0; i < SEGS; i++) {
    const [a0, a1] = segA(i), path = wedge(cx, cy, a0, a1, R.seg0, R.seg1);
    const gr = g.createLinearGradient(cx - 140, cy - 150, cx + 140, cy); gr.addColorStop(0, '#2b2218'); gr.addColorStop(1, '#0b0907'); fillPath(g, path, gr);
    litSegment(g, cx, cy, i, R.seg0, R.seg1, R.bulb, st.lit[i] || 0, R.socket);
    gline(g, wedgePts(cx, cy, a0, a1, R.seg0, R.seg1), { w: 2, closed: true, bb: [cx - 170, cy - 170, cx + 170, cy], sheen: .3 + i * .08 });
  }
  // hub pad: a small lacquer fan with gold ribs
  const hub = new Path2D(); hub.arc(cx, cy, 58, Math.PI, 0); hub.closePath();
  const pg = g.createRadialGradient(cx, cy, 4, cx, cy, 58); pg.addColorStop(0, '#2a2016'); pg.addColorStop(1, '#070605'); fillPath(g, hub, pg);
  for (let i = 1; i < 12; i++) { const a = Math.PI + Math.PI * i / 12; gline(g, [[cx + Math.cos(a) * 24, cy + Math.sin(a) * 24], [cx + Math.cos(a) * 50, cy + Math.sin(a) * 50]], { w: 1, alpha: .7, bb: [cx - 60, cy - 60, cx + 60, cy] }); }
  gline(g, arcPts(cx, cy, 58, Math.PI, Math.PI * 2, 40), { w: 2.2, bb: [cx - 60, cy - 60, cx + 60, cy] });
  // needle (points at the middle of segment `needle`)
  const a = lerp(segMid(0), segMid(SEGS - 1), clamp(st.needle / (SEGS - 1), -.05, 1.05)), r = R.seg0 - 4;
  const tip = [cx + Math.cos(a) * r, cy + Math.sin(a) * r], nx = -Math.sin(a), ny = Math.cos(a), tail = [cx - Math.cos(a) * 20, cy - Math.sin(a) * 20];
  const pts = [tip, [cx + nx * 7, cy + ny * 7], tail, [cx - nx * 7, cy - ny * 7]];
  g.save(); g.fillStyle = 'rgba(0,0,0,.6)'; g.fill(toPath(pts.map(([x, y]) => [x + 3, y + 4]), true));
  g.fillStyle = goldGrad(g, cx - 90, cy - 90, cx + 90, cy + 20, { sheen: .4 }); g.fill(toPath(pts, true)); g.restore();
  gline(g, [...pts, pts[0]], { w: 1.2, bb: [cx - 90, cy - 90, cx + 90, cy + 30] });
  g.save(); g.beginPath(); g.arc(cx, cy, 17, 0, D.TAU); g.fillStyle = goldGrad(g, cx - 17, cy - 17, cx + 17, cy + 17, { sheen: .3 }); g.fill();
  g.beginPath(); g.arc(cx, cy, 7, 0, D.TAU); g.fillStyle = '#2a1f12'; g.fill(); g.restore();
}

// ---------- entablature + title ----------
const notchRect = (x0, y0, x1, y1, n) => [[x0 + n, y0], [x1 - n, y0], [x1 - n, y0 + n], [x1, y0 + n], [x1, y1 - n], [x1 - n, y1 - n], [x1 - n, y1], [x0 + n, y1], [x0 + n, y1 - n], [x0, y1 - n], [x0, y0 + n], [x0 + n, y0 + n]];
export function entablature(g) {
  const panel = notchRect(ENT.x0, ENT.y0, ENT.x1, ENT.y1, 16);
  fillPath(g, toPath(panel, true), vgrad(g, ENT.y0, ENT.y1, [[0, '#17120c'], [.5, '#050403'], [1, '#120e09']]));
  gline(g, panel, { w: 2.6, closed: true, bb: [ENT.x0, ENT.y0, ENT.x1, ENT.y1], sheen: .4 });
  gline(g, notchRect(ENT.x0 + 12, ENT.y0 + 12, ENT.x1 - 12, ENT.y1 - 12, 10), { w: 1.2, closed: true, bb: [ENT.x0, ENT.y0, ENT.x1, ENT.y1], sheen: .55 });
}
let TL_ = null;
export function layoutTitle(g) {
  setFont(g, TITLE.size, 700, FT.title);
  const lines = [TITLE.l1, TITLE.l2].map(s => {
    const w = g.measureText(s).width, n = s.length, track = (TITLE.width - w) / (n - 1), xs = [];
    for (let i = 0; i < n; i++) xs.push(g.measureText(s.slice(0, i)).width + i * track);
    return { s, w, track, xs };
  });
  TL_ = { lines, cap: g.measureText('H').actualBoundingBoxAscent };
  return TL_;
}
function drawLine(g, L, baseline, cap, sheenX) {
  const x0 = CX - TITLE.width / 2;
  g.save(); setFont(g, TITLE.size, 700, FT.title); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const each = fn => L.s.split('').forEach((ch, i) => fn(ch, x0 + L.xs[i]));
  g.fillStyle = 'rgba(0,0,0,.75)'; each((ch, x) => g.fillText(ch, x + 3, baseline + 4));
  g.strokeStyle = C.gold0; g.lineWidth = 3; g.lineJoin = 'round'; each((ch, x) => g.strokeText(ch, x, baseline));
  g.fillStyle = 'rgba(255,244,210,.85)'; each((ch, x) => g.fillText(ch, x - 1.2, baseline - 1.2));
  const gr = g.createLinearGradient(0, baseline - cap - 4, 0, baseline + 4);
  gr.addColorStop(0, '#f6dc94'); gr.addColorStop(.22, '#e7c46e'); gr.addColorStop(.48, '#9c7631'); gr.addColorStop(.56, '#c9a24b'); gr.addColorStop(.78, '#f3d98b'); gr.addColorStop(1, '#a8823a');
  g.fillStyle = gr; each((ch, x) => g.fillText(ch, x, baseline));
  if (sheenX !== null) {
    const sg = g.createLinearGradient(sheenX - 110, baseline - cap, sheenX + 110, baseline);
    sg.addColorStop(0, 'rgba(255,250,232,0)'); sg.addColorStop(.5, 'rgba(255,250,232,.85)'); sg.addColorStop(1, 'rgba(255,250,232,0)');
    g.fillStyle = sg; each((ch, x) => g.fillText(ch, x, baseline));
  }
  g.restore();
}
// sheen: 0..1 position of a light sweep across the title (null = none)
export function title(g, sheen = null) {
  const T = TL_ || layoutTitle(g), sx = sheen === null ? null : lerp(CX - 600, CX + 600, sheen);
  drawLine(g, T.lines[0], TITLE.b1, T.cap, sx);
  drawLine(g, T.lines[1], TITLE.b2, T.cap, sx === null ? null : sx + 80);
}
export const titleBoxes = () => { const c = (TL_ && TL_.cap) || 70; return { title1: [CX - TITLE.width / 2, TITLE.b1 - c, CX + TITLE.width / 2, TITLE.b1], title2: [CX - TITLE.width / 2, TITLE.b2 - c, CX + TITLE.width / 2, TITLE.b2] }; };
// QUEEN ◆ 1975; sheen = 0..1 light sweep (null = rest). Returns the two word boxes (world).
export function subline(g, sheen = null) {
  setFont(g, SUB.size, 600, FT.sans, 'expanded');
  const tw = s => g.measureText(s).width + (s.length - 1) * SUB.track;
  const left = 'QUEEN', right = '1975', wl = tw(left), wr = tw(right), y = SUB.y;
  g.save(); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const drawT = (s, x) => { let xx = x; for (const ch of s) { g.fillStyle = 'rgba(0,0,0,.7)'; g.fillText(ch, xx + 2, y + 3); g.fillStyle = goldGrad(g, x, y - 30, x + 200, y, { sheen: sheen === null ? .45 : lerp(-.2, 1.2, sheen), hot: 1 }); g.fillText(ch, xx, y); xx += g.measureText(ch).width + SUB.track; } };
  drawT(left, CX - SUB.gap / 2 - wl); drawT(right, CX + SUB.gap / 2);
  g.restore();
  const dy = y - 13, r = 8;
  D.drawShape(g, [[CX, dy - r], [CX + r, dy], [CX, dy + r], [CX - r, dy]], { lw: 1.4 });
  gline(g, [[CX - SUB.gap / 2 - wl - 24, dy], [CX - SUB.gap / 2 - wl - 60, dy]], { w: 1.4 });
  gline(g, [[CX + SUB.gap / 2 + wr + 24, dy], [CX + SUB.gap / 2 + wr + 60, dy]], { w: 1.4 });
  return { artist: [CX - SUB.gap / 2 - wl, y - 26, CX - SUB.gap / 2, y], year: [CX + SUB.gap / 2, y - 26, CX + SUB.gap / 2 + wr, y] };
}

// ---------- pelmet: lacquer valance stepping down to the axis ----------
export function pelmet(g) {
  const { x0, x1 } = OPEN, y0 = ENT.y1 + 6, yb = OPEN.y0 + 10, hw = (x1 - x0) / 2;
  const steps = [[0, yb + 30], [52, yb + 20], [118, yb + 10], [204, yb]], prof = [];
  for (let i = 0; i < steps.length; i++) { const [d, y] = steps[i], dn = i + 1 < steps.length ? steps[i + 1][0] : hw; prof.push([CX - d, y], [CX - dn, y]); }
  const lowL = prof.slice().reverse(), lowR = mirror(prof);
  const outline = [[CX - hw, y0], [CX + hw, y0], ...lowR.slice().reverse(), ...prof];
  fillPath(g, toPath(outline, true), vgrad(g, y0, yb + 30, [[0, '#1a140d'], [1, '#080605']]));
  gline(g, [[CX - hw, y0], [CX + hw, y0]], { w: 2, bb: [x0, y0, x1, yb] });
  gline(g, [...lowL, ...lowR.slice(1)], { w: 2.4, double: 5, bb: [x0, y0, x1, yb + 50] });
}

// ---------- the curtain ----------
// open: 0 closed … 1 gathered at the edges. up: house light on the velvet (0..1). seam: light through the closed seam (0..1).
// shadows: [{x, a, flip}] silhouettes cast on the velvet from behind (multiply-dark), drawn before the light falloff.
// spot: {a, r} a follow-spot pool on the velvet from the front (lighter)
export function curtain(g, { open = 0, up = 1, seam = 0, shadows = [], spot = null, shadowFig = null, sway = 0 } = {}) {
  const { x0, x1, y0, y1 } = OPEN, hemY = y1 - 44;
  for (const leaf of [0, 1]) {
    // a leaf is gathered toward its outer edge: its pleats keep their count, their width shrinks
    const outer = leaf ? x1 : x0, inner = lerp(CX, outer, open * .9), a = Math.min(outer, inner), b = Math.max(outer, inner), n = 7;
    if (b - a < 1) continue;
    g.save(); g.beginPath(); g.rect(a, y0, b - a, y1 - y0 + 2); g.clip();
    g.fillStyle = P.velvetDD; g.fillRect(a, y0, b - a, y1 - y0);
    const edges = [a]; for (let i = 1; i < n; i++) edges.push(lerp(a, b, i / n) + (D.hash(i * 3.7 + leaf * 11) - .5) * 12 * (b - a) / (CX - x0)); edges.push(b);
    for (let i = 0; i < n; i++) {
      const pa = edges[i], pb = edges[i + 1], wv = pb - pa, posL = (pa + wv / 2 - x0) / (x1 - x0), lightK = lerp(1.0, .62, posL);
      const base = mix(P.velvetD, P.velvet, lightK), hi = mix(P.velvet, P.velvetL, lightK * .55 + open * .2);
      const path = new Path2D(); path.moveTo(pa, y0); path.lineTo(pb, y0); path.lineTo(pb, hemY); path.quadraticCurveTo((pa + pb) / 2, hemY + 12, pa, hemY); path.closePath();
      const sw = .07 * Math.sin(sway + i * 1.7 + leaf * 2.3);   // the velvet breathes: each fold's highlight drifts a little
      g.fillStyle = hgrad(g, pa, pb, [[0, P.velvetDD], [.14, mix(P.velvetD, base, .6)], [.36 + sw, hi], [.6 + sw * .6, base], [.86, P.velvetD], [1, P.velvetDD]]); g.fill(path);
      const hem = new Path2D(); hem.moveTo(pa, hemY - 2); hem.quadraticCurveTo((pa + pb) / 2, hemY + 10, pb, hemY - 2); hem.lineTo(pb, hemY - 18); hem.quadraticCurveTo((pa + pb) / 2, hemY - 6, pa, hemY - 18); hem.closePath();
      g.fillStyle = goldGrad(g, pa, hemY - 18, pb, hemY + 8, { sheen: .3 + .4 * (1 - posL) }); g.fill(hem);
      g.strokeStyle = 'rgba(40,20,5,.8)'; g.lineWidth = 1.2; g.stroke(hem);
      for (let x = pa + 3; x < pb - 2; x += Math.max(2.5, 5 * wv / 55)) { const u = (x - pa) / wv, yy = hemY + 2 + 12 * 4 * u * (1 - u) * .5; g.strokeStyle = mix('#8a6a2a', '#e8c873', (1 - posL) * .7); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, yy + 3); g.lineTo(x, yy + 18); g.stroke(); }
    }
    for (let i = 1; i < n; i++) { g.fillStyle = 'rgba(16,1,4,.85)'; g.fillRect(edges[i] - 1.5, y0, 3, hemY - y0 + 6); }
    // shadows cast from behind (only while the curtain is closed enough to carry them)
    if (shadowFig) for (const s of shadows) if (s.a > 0) { g.save(); g.globalAlpha = s.a; g.filter = 'blur(1.5px)'; g.fillStyle = 'rgba(14,0,3,.78)'; shadowFig(g, s); g.restore(); }
    g.fillStyle = vgrad(g, y0, y0 + 130, [[0, 'rgba(5,1,2,.85)'], [1, 'rgba(5,1,2,0)']]); g.fillRect(a, y0, b - a, 130);
    g.fillStyle = vgrad(g, y1 - 200, y1, [[0, 'rgba(5,1,2,0)'], [1, 'rgba(5,1,2,.5)']]); g.fillRect(a, y1 - 200, b - a, 200);
    g.fillStyle = hgrad(g, x0, x1, [[0, 'rgba(0,0,0,0)'], [.5, 'rgba(0,0,0,.08)'], [1, 'rgba(0,0,0,.35)']]); g.fillRect(a, y0, b - a, y1 - y0);
    if (spot && spot.a > 0) {   // a follow spot from the front of house: a warm pool on the velvet
      g.save(); g.globalCompositeOperation = 'lighter'; g.translate(spot.x ?? CX, spot.y ?? (y0 + y1) / 2 + 10); g.scale(1, 1.25);
      const sg = g.createRadialGradient(0, 0, 0, 0, 0, spot.r); sg.addColorStop(0, `rgba(255,226,170,${.42 * spot.a})`); sg.addColorStop(.7, `rgba(255,200,130,${.30 * spot.a})`); sg.addColorStop(.86, `rgba(255,190,120,${.10 * spot.a})`); sg.addColorStop(1, 'rgba(255,190,120,0)');
      g.fillStyle = sg; g.fillRect(-spot.r, -spot.r, 2 * spot.r, 2 * spot.r); g.restore();
    }
    g.fillStyle = `rgba(4,2,2,${clamp(1 - up) * .95})`; g.fillRect(a, y0, b - a, y1 - y0);
    g.restore();
    // the leaf's inner edge catches the light (gold rim) once it moves
    if (open > 0) gline(g, [[inner, y0 + 20], [inner, hemY]], { w: 1.6, alpha: .8, bb: [inner - 4, y0, inner + 4, y1] });
  }
  if (open <= 0 && seam > 0) seamLight(g, seam);
}
function seamLight(g, k) {
  const { y0, y1 } = OPEN, top = y0 + 50, wB = 6;
  const gap = [[CX, top], [CX + 1, top + 120], [CX + wB, y1], [CX - wB, y1], [CX - 1, top + 120]];
  g.save(); g.beginPath(); g.rect(OPEN.x0, y0, OPEN.x1 - OPEN.x0, y1 - y0); g.clip(); g.globalCompositeOperation = 'lighter';
  const spill = g.createRadialGradient(CX, y1 - 30, 8, CX, y1 - 110, 300);
  spill.addColorStop(0, `rgba(255,190,110,${.42 * k})`); spill.addColorStop(.5, `rgba(255,170,90,${.12 * k})`); spill.addColorStop(1, 'rgba(255,170,90,0)');
  g.save(); g.translate(CX, 0); g.scale(.45, 1); g.translate(-CX, 0); g.fillStyle = spill; g.fillRect(CX - 1000, y0, 2000, y1 - y0); g.restore();
  g.fillStyle = vgrad(g, top, y1, [[0, 'rgba(255,241,207,0)'], [.45, `rgba(255,236,196,${.38 * k})`], [1, `rgba(255,248,230,${.9 * k})`]]); g.fill(toPath(gap, true));
  g.restore();
  for (const s of [-1, 1]) gline(g, [[CX + s * 1.5, top - 24], [CX + s * 2, top + 120], [CX + s * (wB + 1.5), y1 - 4]], { w: 1.3, alpha: .3 + .6 * k, bb: [CX - 10, y0, CX + 10, y1] });
  g.save(); g.globalCompositeOperation = 'lighter'; g.translate(CX, y1 + 6); g.scale(1, .14);
  const pool = g.createRadialGradient(0, 0, 0, 0, 0, 320); pool.addColorStop(0, `rgba(255,224,170,${.75 * k})`); pool.addColorStop(.35, `rgba(255,190,110,${.22 * k})`); pool.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = pool; g.fillRect(-320, -320, 640, 640); g.restore();
}

// ---------- the programme ribbon ("too long"): a lacquer band with gold keylines unrolling from the axis to both sides,
// wider than the house; u 0..1 = unrolled, scroll = px the pattern has travelled (it keeps running). y = band centre (world).
export function ribbon(g, u, scroll = 0, y = (OPEN.y0 + OPEN.y1) / 2 + 2) {
  if (u <= 0) return;
  const hw = 30 + 980 * u, h = 58, x0 = CX - hw, x1 = CX + hw;
  g.save();
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x0, y - h / 2 + 8, x1 - x0, h);                         // its shadow on the velvet
  const gr = g.createLinearGradient(0, y - h / 2, 0, y + h / 2); gr.addColorStop(0, '#1d1710'); gr.addColorStop(.5, '#0b0907'); gr.addColorStop(1, '#16110b');
  g.fillStyle = gr; g.fillRect(x0, y - h / 2, x1 - x0, h);
  g.beginPath(); g.rect(x0, y - h / 2, x1 - x0, h); g.clip();
  // the running pattern: a medallion (six-ray fan) every 180 px, diamonds between, moving outward from the axis on both sides
  for (const s of [-1, 1]) for (let k = -1; k < 8; k++) {
    const d = ((scroll % 180) + 180) % 180 + k * 180, x = CX + s * d;
    D.sunburst(g, x, y + 14, { rays: 7, r0: 6, r1: 24, a0: Math.PI, a1: Math.PI * 2, mode: 'lines', w: 1.6, alpha: .9 });
    for (let j = 1; j < 4; j++) { const xd = x + s * j * 45, r = 5; D.drawShape(g, [[xd, y - r], [xd + r, y], [xd, y + r], [xd - r, y]], { lw: 1 }); }
  }
  g.restore();
  for (const yy of [y - h / 2 + 6, y + h / 2 - 6]) gline(g, [[x0, yy], [x1, yy]], { w: 1.6, bb: [x0, yy - 4, x1, yy + 4] });
  gline(g, [[x0, y - h / 2], [x1, y - h / 2]], { w: 2.4, bb: [x0, y - h, x1, y] }); gline(g, [[x0, y + h / 2], [x1, y + h / 2]], { w: 2.4, bb: [x0, y, x1, y + h] });
  // the two rolls riding the ends
  for (const x of [x0, x1]) {
    const rg = g.createLinearGradient(x - 14, 0, x + 14, 0); rg.addColorStop(0, '#0a0806'); rg.addColorStop(.45, '#3b2f22'); rg.addColorStop(1, '#0a0806');
    g.fillStyle = rg; g.fillRect(x - 14, y - h / 2 - 8, 28, h + 16);
    for (const yy of [y - h / 2 - 8, y + h / 2 + 8]) { g.beginPath(); g.ellipse(x, yy, 14, 5, 0, 0, D.TAU); g.fillStyle = goldGrad(g, x - 14, yy - 5, x + 14, yy + 5, { sheen: .5 }); g.fill(); }
  }
}
