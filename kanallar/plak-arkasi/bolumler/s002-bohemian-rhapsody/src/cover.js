// cover.js · publish/cover.jpg of "Bohemian Rhapsody" (index.html?cover=1). Not part of the film: main.js enters here only with ?cover=1.
// The same opera house as the film's first frame (theatre.js), drawn through the house camera 10 % closer (title, dial and curtain grow
// together, nothing is resampled). Where the film has its narration block the house now stands on a stage front of its own: a lacquer
// fascia with nine gold fans under the nine footlight hoods, three steps and a polished floor that takes the light of the curtain's seam.
import { makeTL } from './timeline.js';
import * as D from './deco.js';
import * as TH from './theatre.js';
const { gline, lerp } = D;

const W = 1080, H = 1920, CX = 540, YC = 780;
const CAM = { s: 1.10, wy: 709.5 };                              // screen y = 780 + (y − wy)·s: the dial's top on y ≈ 290, the stage lip on y ≈ 1524
const FB = YC, WORLD_BOTTOM = CAM.wy + (H - FB) / CAM.s + 4;     // world y of the frame's bottom edge
const pulse = (p) => { const f = p - Math.floor(p); return f < .12 ? f / .12 : Math.pow(1 - (f - .12) / .88, 2.4); };   // as film.js
const vg = (g, y0, y1, stops) => { const r = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => r.addColorStop(o, c)); return r; };

function stageFront(g) {
  const x0 = TH.OPEN.x0 - TH.PIL, x1 = TH.OPEN.x1 + TH.PIL, top = TH.LIP + 5, base = 1500, L = -40, R = W + 40;
  const STEP = 30, FLOOR = base + 3 * STEP;                      // three steps, then the floor
  // ---- the polished floor: long boards running to the stage's axis; the curtain and the seam lie in the lacquer as soft colour only
  g.fillStyle = vg(g, FLOOR, WORLD_BOTTOM, [[0, '#120d09'], [.5, '#0a0705'], [1, '#050403']]); g.fillRect(L, FLOOR, R - L, WORLD_BOTTOM - FLOOR);
  g.save(); g.beginPath(); g.rect(L, FLOOR, R - L, WORLD_BOTTOM - FLOOR); g.clip();
  g.save(); g.translate(CX, FLOOR); g.scale(1, .34);
  const red = g.createRadialGradient(0, 0, 0, 0, 0, 470); red.addColorStop(0, 'rgba(168,32,43,.34)'); red.addColorStop(.6, 'rgba(150,26,36,.14)'); red.addColorStop(1, 'rgba(150,26,36,0)');
  g.fillStyle = red; g.fillRect(-470, 0, 940, 470); g.restore();
  const vy = 1190;
  for (let i = -7; i <= 7; i++) { const xb = CX + (i + .5) * 150, k = (FLOOR - vy) / (WORLD_BOTTOM - vy), xt = lerp(CX, xb, k); gline(g, [[xt, FLOOR], [xb, WORLD_BOTTOM]], { w: 1, alpha: .2, bb: [0, FLOOR, W, WORLD_BOTTOM] }); }
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = vg(g, FLOOR, FLOOR + 150, [[0, 'rgba(255,214,150,.46)'], [.5, 'rgba(255,190,110,.10)'], [1, 'rgba(255,190,110,0)']]); g.fillRect(CX - 4, FLOOR, 8, 150);
  g.restore();
  D.glow(g, CX, FLOOR + 6, 300, '#ffbe6e', .16, .28);
  // ---- three steps, widening toward the viewer (drawn from the lowest up)
  for (let i = 2; i >= 0; i--) {
    const y = base + i * STEP, grow = (i + 1) * 34, a = x0 - grow, b = x1 + grow;
    g.fillStyle = vg(g, y, y + STEP, [[0, '#241b12'], [.22, '#120d09'], [1, '#070504']]); g.fillRect(a, y, b - a, STEP);
    g.save(); g.beginPath(); g.rect(a, y, b - a, STEP); g.clip(); g.globalCompositeOperation = 'lighter'; D.glow(g, CX, y + 4, 340 - i * 30, '#ffb765', .17, .16); g.restore();   // the seam's light on each tread
    gline(g, [[a, y + STEP], [a, y], [b, y], [b, y + STEP]], { w: i ? 1.8 : 2.2, sheen: .45, bb: [a, y - 4, b, y + 4] });
  }
  // ---- the fascia under the lip
  g.fillStyle = vg(g, top, base, [[0, '#17120c'], [.45, '#090705'], [1, '#110d08']]); g.fillRect(x0, top, x1 - x0, base - top);
  const panelTop = top + 12, panelBase = base - 12, xa = TH.OPEN.x0, xb = TH.OPEN.x1;
  // the nine fans: one under each footlight hood, opening upward like the crown dial
  const fanR = 39, fanY = panelBase - 7;
  for (let i = 0; i < TH.FOOT.n; i++) {
    const x = lerp(TH.FOOT.x0, TH.FOOT.x1, i / (TH.FOOT.n - 1));
    D.fan(g, x, fanY, fanR, { ribs: 7, fill: '#6a4a1a', ring: .34 });
    D.fan(g, x, fanY, fanR * .34, { ribs: 1, fill: '#a57f38', line: false });
  }
  gline(g, [[xa, panelBase], [xb, panelBase]], { w: 1.8, bb: [xa, panelBase - 4, xb, panelBase + 4], sheen: .5 });
  gline(g, [[xa, panelTop], [xb, panelTop]], { w: 1.2, bb: [xa, panelTop - 4, xb, panelTop + 4], sheen: .55 });
  // the pilasters come down to the steps as plinths
  for (const s of [-1, 1]) {
    const p0 = s < 0 ? x0 : TH.OPEN.x1, p1 = p0 + TH.PIL;
    g.fillStyle = vg(g, top, base, [[0, '#1d1710'], [1, '#090705']]); g.fillRect(p0, top, TH.PIL, base - top);
    gline(g, [[p0, base], [p0, top], [p1, top], [p1, base]], { w: 1.8, bb: [p0, top, p1, base], sheen: .42 });
    for (let j = 0; j < 3; j++) { const x = p0 + TH.PIL * (.28 + .22 * j), ins = j === 1 ? 18 : 30; gline(g, [[x, top + ins], [x, base - ins]], { w: 1.4, bb: [p0, top, p1, base], sheen: .3 + .1 * j }); }
  }
  // the seam's light spills over the lip onto the fascia
  g.save(); g.globalCompositeOperation = 'lighter'; D.glow(g, CX, top, 250, '#ffc47a', .26, .42); g.restore();
}

export function startCover(canvas, data) {
  const g = canvas.getContext('2d'), TL = makeTL(data.timeline), t = .1, p = TL.pos(t);
  function render() {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    g.setTransform(CAM.s, 0, 0, CAM.s, CX * (1 - CAM.s), YC - CAM.wy * CAM.s);
    TH.background(g, 1, .012 * p);
    TH.curtain(g, { open: 0, up: 1, seam: .6 + .4 * pulse(p), sway: 1.4 * p });
    TH.proscenium(g);
    TH.pelmet(g);
    TH.footlights(g, new Array(TH.FOOT.n).fill(0));
    TH.entablature(g);
    TH.title(g, null);
    TH.subline(g, null);
    { const L = [TH.bulbLevel(t + 10) + .12 * pulse(p), 0, 0, 0, 0, 0]; TH.dial(g, { lit: L, needle: 0 }); }
    stageFront(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    D.vignette(g, W, H, .3);
  }
  window.DUR = 1; window.EV = []; window.TEXTS = () => [];
  window.render = render;
  render();
  window.READY = true;
}
