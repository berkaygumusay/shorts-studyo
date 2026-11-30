// "Yesterday" — intro page / cover. Watercolor Brush. 1080×1920, DUR 4 s.
// Engine (mk, drawS, drawList, withSeed, easing, noise) is the demo's engine.js, copied to src/ with W/H changed.
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const Q = new URLSearchParams(location.search);
const SIG = Q.get('sig') !== '0';
window.DUR = 4; window.EV = [];

// ---------- palette (3–5 hues + ink; gold is the one accent: the morning light) ----------
const WALL = '#cbbba6', WALL2 = '#bdb3a8', FLOOR = '#c9a985', WOOD = '#94643f', WOOD2 = '#6b4330',
  PIANO = '#5e4130', PIANO2 = '#40291d', BLUE = '#8ea2b4', BLUE2 = '#6f859b', BLUE3 = '#566b81',
  SHADE = '#aab2b8', GOLD = '#e6b865';

let PAPER_IMG;
const mkCanvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
let BK1, BK2, MK, SCR;           // scratch canvases
const G = {};                    // stroke groups {S, t0, t1, cache}
let LIGHT, PILL = [], TIDE = [], SHEETS = {};

// ---------- helpers ----------
const pathOf = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; };
function paperIn(c, path) { c.save(); c.clip(path); c.drawImage(PAPER_IMG, 0, 0); c.restore(); }   // reserved paper (never a white fill)
// puffy pillow outline
function pillow(cx, cy, a, b, seed) {
  const pts = [];
  for (let i = 0; i < 64; i++) {
    const th = i / 64 * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
    const r = 1 + .05 * (vnoise(seed + i * .35) - .5) * 2;
    let x = Math.sign(c) * Math.pow(Math.abs(c), .58) * a * r, y = Math.sign(s) * Math.pow(Math.abs(s), .55) * b * r;
    y *= 1 - .12 * Math.pow(Math.abs(c), 6);           // ears pinch in a little
    if (s > 0) y *= 1 + .08 * (1 - Math.abs(c));       // belly sags
    pts.push([cx + x, cy + y]);
  }
  return pts;
}
// bed geometry: mattress top from back edge (y 1070) to front edge (y 1372)
const BY0 = 1070, BY1 = 1372, bxl = y => 212 - (y - BY0) / (BY1 - BY0) * 96, bxr = y => 868 + (y - BY0) / (BY1 - BY0) * 96;

// ---------- build (all strokes and washes under fixed seeds) ----------
// ragged outline: points along a polyline with low-frequency wobble
function ragged(pts, amp, f, seed) { return pts.map(([x, y], i) => [x + (vnoise(seed + i * f) - .5) * amp, y + (vnoise(seed + 50 + i * f) - .5) * amp]); }
function edgeRun(x0, y0, x1, y1, step) { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / step)), o = []; for (let i = 0; i < n; i++) o.push([lerp(x0, x1, i / n), lerp(y0, y1, i / n)]); return o; }
function blob(corners, amp, step, seed) { let P = []; for (let i = 0; i < corners.length; i++) { const a = corners[i], b = corners[(i + 1) % corners.length]; P = P.concat(edgeRun(a[0], a[1], b[0], b[1], step)); } return ragged(P, amp, .37, seed); }
function wash(c, pts, fill, a, passes = 3, jit = 4) {
  for (let p = 0; p < passes; p++) {
    c.beginPath(); pts.forEach(([x, y], i) => { const j = i % 3 === 0 ? jit : 0, xx = x + rnd(-j, j), yy = y + rnd(-j, j); i ? c.lineTo(xx, yy) : c.moveTo(xx, yy); });
    c.closePath(); c.globalAlpha = a / passes * 1.6; c.fillStyle = fill; c.fill();
  }
  c.globalAlpha = 1;
}
const brushRun = (x0, y0, x1, y1, w, col, a, o = {}) => mk(qcurve(x0, y0, x1, y1, o.bend ?? rnd(-8, 8), Math.max(6, Math.round(Math.hypot(x1 - x0, y1 - y0) / 30))), w, col, { prof: o.prof || 'brush', a, rough: o.rough ?? .25, nb: o.nb });
let MOTTLE = null;
function mottle() {          // smooth blotchy alpha field: pigment settles unevenly
  const out = mkCanvas(), o = out.getContext('2d');
  withSeed(99, () => { for (const [w, h, a] of [[18, 32, .55], [60, 107, .35]]) {
    const s = document.createElement('canvas'); s.width = w; s.height = h; const g = s.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { g.fillStyle = `rgba(0,0,0,${(rnd() ** 1.6 * a).toFixed(3)})`; g.fillRect(x, y, 1, 1); }
    o.imageSmoothingQuality = 'high'; o.drawImage(s, 0, 0, W, H);
  } });
  return out;
}
function washCanvas(seed, fn, mott = .5) {
  const c = mkCanvas(), g = c.getContext('2d'); withSeed(seed, () => fn(g));
  if (mott > 0) { MOTTLE = MOTTLE || mottle(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = mott; g.drawImage(MOTTLE, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  return c;
}

function build() {
  // wall: one pooled wash, ragged on every side (a vignette), with a few broad brush passes for texture
  G.wall = { t0: .15, t1: 1.3, dir: 'x',
    wash: washCanvas(10, c => {
      const P = blob([[44, 706], [1036, 694], [1050, 1428], [30, 1432]], 34, 22, 3);
      wash(c, P, WALL, .62);
      wash(c, blob([[60, 1180], [1030, 1170], [1040, 1430], [40, 1432]], 26, 24, 8), WALL2, .3);
      c.globalCompositeOperation = 'destination-out';
      for (const [x0, x1] of [[20, 150], [1060, 930]]) { const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(Math.min(x0, x1), 600, Math.abs(x1 - x0), 900); }
      c.globalCompositeOperation = 'source-over';
    }),
    S: withSeed(11, () => {
      const S = [];
      for (let i = 0; i < 9; i++) { const y = rnd(730, 1400), x0 = rnd(50, 420); S.push(brushRun(x0, y, x0 + rnd(380, 620), y + rnd(-14, 14), rnd(40, 64), i % 2 ? WALL2 : WALL, .24, { nb: 8 })); }
      return S;
    }) };
  // window light on the wall: the four panes of a sash window, skewed (low sun from the upper right)
  const pane = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const L = { x0: 352, x1: 600, y0: 728, y1: 948, mx: 478, my: 840, bar: 15, sk: 84 };
  const skAt = y => (y - L.y0) / (L.y1 - L.y0) * L.sk;
  LIGHT = [pane(L.x0, L.y0, L.mx - L.bar / 2, L.my - L.bar / 2), pane(L.mx + L.bar / 2, L.y0, L.x1, L.my - L.bar / 2),
    pane(L.x0, L.my + L.bar / 2, L.mx - L.bar / 2, L.y1), pane(L.mx + L.bar / 2, L.my + L.bar / 2, L.x1, L.y1)]
    .map((p, k) => withSeed(80 + k, () => blob(p, 5, 18, 20 + k * 9)).map(([x, y]) => [x - skAt(y), y]));
  LIGHT.path = new Path2D(); for (const p of LIGHT) LIGHT.path.addPath(pathOf(p));
  LIGHT.mask = mkCanvas(); { const m = LIGHT.mask.getContext('2d'); m.filter = 'blur(3px)'; m.fillStyle = '#000'; m.fill(LIGHT.path); m.filter = 'none'; }   // soft-edged reserve, built once
  LIGHT.glaze = washCanvas(85, c => { for (const p of LIGHT) wash(c, p, GOLD, .3, 3, 3); for (const p of LIGHT) wash(c, ragged(p.slice(0, Math.ceil(p.length / 2)).concat([[p[0][0] + 60, p[0][1] + 60]]), 6, .4, 4), '#efd08f', .18, 2, 3); });

  // upright piano at the left, beside the bed (its left end runs off into the vignette)
  G.piano = { t0: .4, t1: 1.45, dir: 'y',
    wash: washCanvas(20, c => {
      const body = blob([[40, 800], [222, 798], [224, 1098], [40, 1100]], 6, 20, 5), low = blob([[40, 1146], [214, 1146], [214, 1404], [40, 1406]], 6, 20, 6);
      wash(c, body, PIANO, .8); wash(c, low, PIANO, .62);
      wash(c, blob([[66, 1176], [176, 1174], [178, 1380], [68, 1382]], 5, 18, 7), PIANO2, .3);    // recessed lower panel
      const fade = c.createLinearGradient(0, 0, 110, 0); fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = fade; c.fillRect(0, 760, 110, 700); c.globalCompositeOperation = 'source-over';
    }),
    S: withSeed(21, () => {
      const S = [];
      for (let i = 0; i < 4; i++) { const y = 840 + i * 24 + rnd(-4, 4), x0 = rnd(70, 110); S.push(mk(qcurve(x0, y, rnd(196, 216), y + rnd(-3, 3), rnd(-3, 3), 8), rnd(16, 22), PIANO2, { prof: 'brush', a: .3, rough: .25, nb: 6 })); }   // dry-brush across the upper panel
      S.push(mk(qcurve(70, 794, 232, 798, -2, 10), 22, PIANO2, { prof: 'brush', a: .88 }));       // lid
      S.push(mk(qcurve(96, 783, 236, 786, -1, 10), 2.6, INK, { prof: 'tip', a: .6, nb: 0, rough: .4 }));
      S.push(mk(qcurve(70, 1140, 240, 1142, 2, 10), 18, PIANO2, { prof: 'brush', a: .88 }));      // key slip
      S.push(mk(qcurve(234, 1084, 236, 1146, 0, 5), 14, PIANO2, { prof: 'even', a: .9, nb: 0 }));  // key cheek
      S.push(mk(qcurve(222, 806, 224, 1090, 2, 12), 6, PIANO2, { prof: 'even', a: .7, nb: 0 }));   // right edge
      S.push(mk(qctrl(212, 1150, 226, 1200, 212, 1260, 8), 18, PIANO2, { prof: 'tip', a: .85 }));  // console leg (curved)
      S.push(mk(qcurve(212, 1250, 214, 1406, 0, 8), 12, PIANO2, { prof: 'even', a: .8, nb: 0 }));
      S.push(mk(qcurve(80, 1410, 236, 1412, 0, 8), 14, PIANO2, { prof: 'brush', a: .8 }));        // toe
      return S;
    }) };
  G.pianoKeys = { t0: 1.15, t1: 1.6, S: withSeed(22, () => {
    const S = [];
    const KX = [92, 108, 140, 156, 172, 206, 222];   // black keys: groups of 2 and 3
    for (const x of KX) S.push(mk(qcurve(x, 1094, x, 1116, 0, 4), 6.5, INK, { prof: 'even', a: .86, nb: 0, rough: .1 }));
    for (let x = 84; x < 232; x += 15.5) S.push(mk(qcurve(x, 1117, x, 1127, 0, 3), 1.4, '#8d8780', { prof: 'even', a: .55, nb: 0, rough: .1 }));   // white key joints
    for (const [x0, x1] of [[86, 146], [154, 212]]) for (let i = 0; i < 4; i++) S.push(mk(qcurve(x0 + 6, 968 + i * 18, x1 - rnd(4, 18), 968 + i * 18, 0, 6), 2.4, '#9c9188', { prof: 'even', a: .42, nb: 0 })); // an open book on the desk, unreadable
    S.push(mk(qcurve(150, 950, 150, 1044, 0, 6), 3, '#8d8178', { prof: 'even', a: .5, nb: 0 }));   // its gutter
    return S;
  }) };
  SHEETS.keys = pathOf([[70, 1090], [228, 1091], [228, 1130], [70, 1130]]);
  SHEETS.desk = pathOf([[80, 946], [150, 940], [218, 946], [216, 1050], [150, 1044], [82, 1050]]);

  // floor
  G.floor = { t0: .6, t1: 1.5, dir: 'x',
    wash: washCanvas(30, c => {
      const g = c.createLinearGradient(0, 1420, 0, 1660); g.addColorStop(0, FLOOR); g.addColorStop(1, mixc(FLOOR, PAPER, .55));
      wash(c, blob([[30, 1426], [1050, 1424], [1030, 1520], [930, 1630], [540, 1668], [150, 1636], [52, 1530]], 44, 22, 11), g, .7);
    }),
    S: withSeed(31, () => {
      const S = [];
      S.push(mk(qcurve(36, 1424, 1044, 1422, 0, 30), 6, '#8f7f70', { prof: 'even', a: .5, nb: 0, rough: .35 }));   // skirting line
      for (let i = 0; i < 6; i++) { const y = rnd(1450, 1620), x0 = rnd(60, 600); S.push(brushRun(x0, y, x0 + rnd(300, 520), y + rnd(-6, 6), rnd(26, 40), mixc(FLOOR, WOOD, .15), .2, { nb: 7 })); }
      for (const x of [150, 930]) S.push(mk(qcurve(x, 1452, x + 2, 1500, 0, 5), 12, WOOD2, { prof: 'even', a: .82, nb: 0 }));   // bed legs
      return S;
    }) };

  // headboard: arched wooden panel
  G.head = { t0: .65, t1: 1.4, dir: 'y',
    wash: washCanvas(40, c => {
      const top = []; for (let i = 0; i <= 24; i++) { const x = lerp(232, 848, i / 24); top.push([x, 934 - Math.sin(i / 24 * Math.PI) * 40]); }
      const P = ragged(top.concat([[848, 1080], [232, 1080]]), 4, .5, 13);
      wash(c, P, WOOD, .5);
    }),
    S: withSeed(41, () => {
      const S = [];
      for (let i = 0; i < 8; i++) {   // staggered dry-brush passes along the panel (wood grain follows the arch)
        const f = (i + .5) / 8, x0 = 238 + rnd(0, 130), x1 = 842 - rnd(0, 150), top = x => 934 - Math.sin((x - 232) / 616 * Math.PI) * 40, pts = [];
        for (let k = 0; k <= 16; k++) { const x = lerp(x0, x1, k / 16); pts.push([x, lerp(top(x) + 14, 1068, f) + rnd(-1.5, 1.5)]); }
        S.push(mk(pts, rnd(20, 26), i % 3 ? WOOD : mixc(WOOD, WOOD2, .3), { prof: 'brush', a: rnd(.36, .46), rough: .25, nb: 8 }));
      }
      for (let i = 0; i < 9; i++) { const x = rnd(260, 820); S.push(mk(qcurve(x, 940 - Math.sin((x - 232) / 616 * Math.PI) * 36, x + rnd(-6, 6), 1072, rnd(-5, 5), 8), rnd(2, 4), WOOD2, { prof: 'tip', a: .32, nb: 0 })); }   // grain
      S.push(mk(qctrl(222, 934, 540, 852, 858, 934, 18), 22, WOOD2, { prof: 'even', a: .88 }));      // arched top rail
      for (const x of [222, 858]) S.push(mk(qcurve(x, 914, x, 1098, 0, 10), 24, WOOD2, { prof: 'even', a: .85 }));   // posts
      S.push(mk(qctrl(226, 924, 540, 842, 854, 924, 18), 3, INK2, { prof: 'tip', a: .55, nb: 0, rough: .4 }));          // ink edge on the rail
      S.push(mk(qcurve(233, 918, 235, 1094, 0, 8), 2.6, INK2, { prof: 'even', a: .5, nb: 0, rough: .4 }));
      return S;
    }) };

  // sheet + blanket
  G.bed = { t0: .85, t1: 1.8, dir: 'x',
    wash: washCanvas(50, c => {
      const top = 1158, P = blob([[bxl(top), top], [bxr(top), top], [bxr(BY1), BY1], [bxl(BY1), BY1]], 7, 22, 14);
      G.bedFoot = pathOf([[bxl(top) + 5, top + 5], [bxl(BY1) + 3, BY1], [bxl(BY1) + 3, 1448], [244, 1448], [244, top + 5]]);   // near-left part over the piano
      wash(c, blob([[130, 1466], [960, 1462], [956, 1500], [134, 1504]], 10, 20, 12), '#7a6858', .34);   // shadow under the bed
      wash(c, P, BLUE, .5);
      const D = []; for (let i = 0; i <= 20; i++) { const x = lerp(bxl(BY1) - 4, bxr(BY1) + 4, i / 20); D.push([x, 1452 + Math.sin(i / 20 * Math.PI) * 6]); }
      wash(c, ragged([[bxl(BY1) - 4, BY1], [bxr(BY1) + 4, BY1]].concat(D.reverse()), 10, .6, 15), BLUE2, .72);
      wash(c, blob([[bxl(1240), 1240], [bxl(1240) + 230, 1236], [bxl(BY1) + 170, BY1 - 4], [bxl(BY1) + 4, BY1 - 2]], 14, 22, 16), BLUE2, .2);   // shadow side
    }),
    S: withSeed(51, () => {
      const S = [];
      S.push(mk(qcurve(bxl(BY0) + 4, BY0, bxl(1160), 1160, 3, 6), 5, SHADE, { prof: 'even', a: .6, nb: 0 }));     // sheet sides
      S.push(mk(qcurve(bxr(BY0) - 4, BY0, bxr(1160), 1160, -3, 6), 5, SHADE, { prof: 'even', a: .6, nb: 0 }));
      for (let i = 0; i < 11; i++) {   // staggered dry-brush passes across the blanket, varied starts and ends
        const y = 1184 + i * 17 + rnd(-4, 4), xl = bxl(y) + 6, xr = bxr(y) - 6, x0 = xl + rnd(0, 140), x1 = xr - rnd(0, 160);
        S.push(mk(qcurve(x0, y + rnd(-3, 3), x1, y + rnd(-5, 5), rnd(-6, 6), 18), rnd(30, 44), i % 3 ? BLUE : mixc(BLUE, BLUE2, .5), { prof: 'brush', a: rnd(.4, .5), rough: .25, nb: 8 }));
      }
      for (let i = 0; i < 4; i++) { const y = rnd(1200, 1340), x0 = bxl(y) + rnd(20, 300); S.push(brushRun(x0, y, Math.min(bxr(y) - 20, x0 + rnd(180, 360)), y + rnd(-8, 8), rnd(18, 26), BLUE2, .36, { nb: 6 })); }
      S.push(mk(qcurve(bxl(1160) - 2, 1164, bxr(1160) + 2, 1164, 4, 20), 20, BLUE2, { prof: 'even', a: .72 }));   // turned-down edge
      S.push(mk(qcurve(bxl(BY1) - 4, BY1 + 2, bxr(BY1) + 4, BY1 + 2, -2, 20), 5, BLUE3, { prof: 'even', a: .75, nb: 0 }));    // bend line
      S.push(mk(qcurve(bxl(1162) - 3, 1162, bxl(BY1) - 5, BY1, 2, 10), 3, INK2, { prof: 'tip', a: .5, nb: 0, rough: .4 }));     // ink edge, near side
      S.push(mk(qcurve(bxl(BY1) - 5, BY1 + 4, bxl(BY1) - 3, 1452, 0, 4), 3, INK2, { prof: 'tip', a: .45, nb: 0, rough: .4 }));
      return S;
    }) };
  G.folds = { t0: 1.45, t1: 2.05, S: withSeed(52, () => {
    const S = [];
    const F = [[300, 1200, 262, 1340, 14], [430, 1218, 392, 1356, -10], [575, 1196, 610, 1330, 12], [715, 1230, 770, 1350, -14], [830, 1204, 886, 1330, 10]];
    for (const [x0, y0, x1, y1, b] of F) S.push(mk(qcurve(x0, y0, x1, y1, b, 10), 11, BLUE3, { prof: 'tip', a: .4, nb: 3 }));
    for (const x of [190, 340, 525, 705, 872]) S.push(mk(qcurve(x, 1382, x + rnd(-10, 10), 1448, rnd(-4, 4), 6), 7, BLUE3, { prof: 'tip', a: .38, nb: 0 }));
    return S;
  }) };

  // two pillows (reserved paper) + their shading
  PILL = [pillow(398, 1084, 150, 60, 3), pillow(688, 1086, 148, 60, 9)].map(pathOf);
  PILL.tint = washCanvas(62, c => {
    for (const cx of [398, 688]) { const g = c.createLinearGradient(cx - 120, 1030, cx + 110, 1150); g.addColorStop(0, 'rgba(203,196,184,0)'); g.addColorStop(.4, 'rgba(206,198,186,.4)'); g.addColorStop(1, 'rgba(168,174,178,.95)'); c.fillStyle = g; c.fillRect(cx - 160, 1010, 320, 160); }
  }, .4);
  G.pillow = { t0: 1.35, t1: 2.15, S: withSeed(61, () => {
    const S = [];
    for (const cx of [398, 688]) {
      S.push(mk(qctrl(cx - 146, 1128, cx, 1156, cx + 146, 1128, 14), 22, SHADE, { prof: 'leaf', a: .62, nb: 3 }));         // cast shadow on the sheet
      S.push(mk(qctrl(cx - 136, 1110, cx, 1140, cx + 136, 1110, 14), 34, '#bfc5c9', { prof: 'leaf', a: .55, nb: 0 }));       // underside, inside the pillow
      S.push(mk(qctrl(cx - 120, 1048, cx - 20, 1036, cx + 110, 1046, 10), 12, '#d2d0cb', { prof: 'leaf', a: .4, nb: 0 }));  // top seam
      S.push(mk(qctrl(cx - 76, 1078, cx - 6, 1100, cx + 66, 1080, 10), 22, '#c9cbca', { prof: 'leaf', a: .45, nb: 0 }));    // the dent of a head
      S.push(mk(qctrl(cx + 24, 1138, cx + 122, 1136, cx + 148, 1096, 8), 3.5, '#7f8b95', { prof: 'tip', a: .38, nb: 0 }));    // edge
      S.push(mk(qcurve(cx - 150, 1050, cx - 128, 1066, 4, 4), 8, SHADE, { prof: 'tip', a: .45, nb: 0 }));                   // ears
      S.push(mk(qcurve(cx + 150, 1050, cx + 128, 1066, -4, 4), 8, SHADE, { prof: 'tip', a: .45, nb: 0 }));
    }
    return S;
  }) };

  // tide line: where the wet edge of the mist stopped, pigment dried darker (short overlapping pieces)
  TIDE = withSeed(71, () => {
    const S = [];
    for (let y0 = 690; y0 < 1640; y0 += rnd(70, 140)) {
      const y1 = Math.min(1650, y0 + rnd(110, 220)), pts = [];
      for (let y = y0; y <= y1; y += 12) pts.push([edgeX(y, 1, 1) + rnd(-1, 1), y]);
      if (pts.length > 2) S.push(mk(pts, rnd(2, 3.6), rnd() < .6 ? '#8a7a6c' : '#7f8a93', { prof: 'leaf', a: rnd(.26, .44), nb: 0, rough: .5 }));
    }
    return S;
  });
}

// ---------- mist (the erasure) ----------
// edge of mist layer k (0 = soft leading veil, 1 = the wet wash that stops) at progress p∈[0,1]
function edgeX(y, k, p) {
  const fin = k ? 632 : 572, base = lerp(1180, fin, p);
  return base + (y - 1100) * .05 + Math.max(0, y - 1440) ** 1.5 * .02 + Math.max(0, 790 - y) ** 1.5 * .03 + (vnoise(y * .0042 + k * 7.3) - .5) * 64 + (vnoise(y * .018 + 3 + k) - .5) * 18;
}
function mistPath(k, p) {
  const P = new Path2D(); P.moveTo(1120, 658);
  for (let y = 658; y <= 1720; y += 8) P.lineTo(edgeX(y, k, p), y);
  P.lineTo(1120, 1720); P.closePath(); return P;
}
function drawMist(t) {
  const L = [[0, 2.45, 3.4, 18, .3, .3], [1, 2.65, 3.7, 2.5, .62, .97]];
  for (const [k, a, b, blur, a0, a1] of L) {
    const p = eio(seg(t, a, b)); if (p <= 0) continue;
    const m = MK.getContext('2d'), x0 = edgeX(1100, k, p);
    m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, W, H);
    const g = m.createLinearGradient(x0, 0, x0 + 460, 0); g.addColorStop(0, `rgba(0,0,0,${a0})`); g.addColorStop(1, `rgba(0,0,0,${a1})`);
    m.filter = `blur(${blur}px)`; m.fillStyle = g; m.fill(mistPath(k, p)); m.filter = 'none';
    m.clearRect(0, 0, W, 652); m.globalCompositeOperation = 'source-in'; m.drawImage(PAPER_IMG, 0, 0); m.globalCompositeOperation = 'source-over';
    ctx.drawImage(MK, 0, 0);
  }
  const d = ss(seg(t, 3.3, 3.95));
  if (d > 0) for (const s of TIDE) drawS(ctx, s, 1, null, d);
}

// ---------- group drawing: wash wiped in with a wavy brush edge, then strokes; finished groups cached ----------
function wipePath(dir, q, seed) {
  const P = new Path2D();
  if (dir === 'x') { const X = y => lerp(-160, W + 160, q) + (vnoise(y * .008 + seed) - .5) * 150; P.moveTo(-10, 0); for (let y = 0; y <= H; y += 20) P.lineTo(X(y), y); P.lineTo(-10, H); }
  else { const Y = x => lerp(600, 1720, q) + (vnoise(x * .01 + seed) - .5) * 90; P.moveTo(0, -10); for (let x = 0; x <= W; x += 20) P.lineTo(x, Y(x)); P.lineTo(W, -10); }
  P.closePath(); return P;
}
function grp(c, g, t) {
  const p = seg(t, g.t0, g.t1); if (p <= 0) return;
  if (p >= 1) {
    if (!g.cache) { g.cache = mkCanvas(); const cc = g.cache.getContext('2d'); if (g.wash) cc.drawImage(g.wash, 0, 0); drawList(cc, g.S, 1); }
    c.drawImage(g.cache, 0, 0); return;
  }
  if (g.wash) { const q = eio(seg(p, 0, .6)); if (q > 0) { c.save(); c.clip(wipePath(g.dir, q, g.t0 * 10)); c.drawImage(g.wash, 0, 0); c.restore(); } }
  drawList(c, g.S, eio(g.wash ? seg(p, .3, 1) : p));
}
let BACK_DONE = null;
function drawBack(t) {        // wall (window light reserved) + headboard (light reserved partly) + gold glaze
  const done = t >= 2.25;
  if (done && BACK_DONE) { ctx.drawImage(BACK_DONE, 0, 0); return; }
  const out = done ? (BACK_DONE = mkCanvas()) : SCR, o = out.getContext('2d');
  o.clearRect(0, 0, W, H);
  const gl = ss(seg(t, 1.45, 2.2));
  for (const [cvx, g, cut] of [[BK1, G.wall, 1], [BK2, G.head, .42]]) {
    const c = cvx.getContext('2d'); c.clearRect(0, 0, W, H);
    grp(c, g, t);
    c.save(); c.globalCompositeOperation = 'destination-out'; c.globalAlpha = cut; c.drawImage(LIGHT.mask, 0, 0); c.restore();
    o.drawImage(cvx, 0, 0);
    if (g === G.wall && gl > 0) { o.globalAlpha = gl; o.drawImage(LIGHT.glaze, 0, 0); o.globalAlpha = 1; }   // gold glaze on the wall only
  }
  ctx.drawImage(out, 0, 0);
}

// ---------- text ----------
const HEADER = 'ŞARKILARIN HİKÂYELERİ · No. 001';   // typed in caps on purpose (toUpperCase would give I, not İ)
// IM FELL's figures are old-style only (001 reads as "ooı"), so the number is set in Cinzel's lining figures
const HSEG = [['ŞARKILARIN HİKÂYELERİ · No. ', '400 30px "Fell Roman"'], ['001', '500 25px "Cinzel"']];
const BYLINE = 'The Beatles · 1965';
const TXT = {};   // measured boxes
function layoutText() {
  ctx.save();
  ctx.font = '400 30px "Fell Roman"'; ctx.letterSpacing = '6px';
  TXT.header = { x: 500, y: 290, size: 30, seg: [] };
  let hw = 0; for (const [txt, f] of HSEG) { ctx.font = f; const w = ctx.measureText(txt).width; TXT.header.seg.push(w); hw += w; }
  TXT.header.w = hw;
  ctx.letterSpacing = '0px';
  let size = 232; ctx.font = `400 ${size}px "Fell Italic"`; let w = ctx.measureText('Yesterday').width;
  if (w > 820) { size = Math.floor(size * 820 / w); ctx.font = `400 ${size}px "Fell Italic"`; w = ctx.measureText('Yesterday').width; }
  TXT.title = { x: 92, y: 528, w, size };
  ctx.font = '400 62px "Fell Italic"';
  TXT.byline = { x: 102, y: 622, w: ctx.measureText(BYLINE).width, size: 62 };
  ctx.restore();
}
function inked(txt, x, y, font, p, o = {}) {      // written in left to right with a soft wet edge
  if (p <= 0) return;
  ctx.save(); ctx.font = font; ctx.letterSpacing = o.ls || '0px'; ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'alphabetic';
  const w = o.span ? o.span[1] - o.span[0] : ctx.measureText(txt).width, x0 = o.span ? o.span[0] : o.align === 'center' ? x - w / 2 : x, a = o.a ?? .92, col = o.col || INK;
  let fill = rgba(col, a);
  if (p < 1) {
    const fe = Math.max(40, (o.size || 60) * .5), edge = lerp(x0 - fe, x0 + w + fe, eo(p));
    fill = ctx.createLinearGradient(edge - fe, 0, edge, 0); fill.addColorStop(0, rgba(col, a)); fill.addColorStop(1, rgba(col, 0));
  }
  ctx.shadowColor = rgba(PAPER, .9); ctx.shadowBlur = o.halo ?? 14;
  ctx.fillStyle = fill; ctx.fillText(txt, x, y);
  ctx.shadowBlur = 0; ctx.fillText(txt, x, y);
  ctx.restore();
}
function drawText(t) {
  if (SIG) {   // header: segments share one left-to-right reveal across the whole line
    const h = TXT.header, span = [h.x - h.w / 2, h.x + h.w / 2]; let x = span[0];
    HSEG.forEach(([txt, f], i) => { inked(txt, x, h.y, f, seg(t, .1, 1.0), { ls: '6px', size: 30, col: INK2, a: .82, halo: 8, span }); x += h.seg[i]; });
  }
  inked('Yesterday', TXT.title.x, TXT.title.y, `400 ${TXT.title.size}px "Fell Italic"`, seg(t, .7, 1.9), { size: TXT.title.size, halo: 18 });
  inked(BYLINE, TXT.byline.x, TXT.byline.y, '400 62px "Fell Italic"', seg(t, 1.4, 2.2), { size: 62, col: INK2, a: .86 });
}
window.TEXTS = t => {
  const out = [], box = (id, text, b, x0) => out.push({ id, text, x0, y0: b.y - b.size, x1: x0 + b.w, y1: b.y + b.size * .3 });
  if (SIG && t >= .1) box('header', HEADER, TXT.header, TXT.header.x - TXT.header.w / 2);
  if (t >= .7) box('title', 'Yesterday', TXT.title, TXT.title.x);
  if (t >= 1.4) box('byline', BYLINE, TXT.byline, TXT.byline.x);
  return out;
};

// ---------- frame ----------
function render(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  ctx.drawImage(PAPER_IMG, 0, 0);
  drawBack(t);
  grp(ctx, G.floor, t);
  grp(ctx, G.piano, t);
  if (t >= G.piano.t0 + .5) { paperIn(ctx, SHEETS.keys); paperIn(ctx, SHEETS.desk); }
  grp(ctx, G.pianoKeys, t);
  { const p = seg(t, G.bed.t0, G.bed.t1); if (p > 0) { ctx.save(); if (p < 1) ctx.clip(wipePath(G.bed.dir, eio(seg(p, 0, .6)), G.bed.t0 * 10)); ctx.clip(G.bedFoot); ctx.drawImage(PAPER_IMG, 0, 0); ctx.drawImage(G.wall.wash, 0, 0); ctx.drawImage(G.floor.wash, 0, 0); ctx.restore(); } }   // the bed hides the piano: repaint what is behind it (wall, floor)
  grp(ctx, G.bed, t);
  grp(ctx, G.folds, t);
  if (t >= G.head.t0 + .2) for (const p of PILL) paperIn(ctx, p);
  const pt = ss(seg(t, 1.3, 1.9)); if (pt > 0) for (const p of PILL) { ctx.save(); ctx.clip(p); ctx.globalAlpha = pt; ctx.drawImage(PILL.tint, 0, 0); ctx.restore(); }
  grp(ctx, G.pillow, t);
  drawMist(t);
  drawText(t);
}
window.render = render;

(async () => {
  PAPER_IMG = new Image(); PAPER_IMG.src = 'src/paper.jpg'; await PAPER_IMG.decode();
  await document.fonts.load('400 30px "Fell Roman"', HEADER); await document.fonts.load('500 25px "Cinzel"', '001');
  await document.fonts.load('400 200px "Fell Italic"', 'Yesterday The Beatles 1965');
  BK1 = mkCanvas(); BK2 = mkCanvas(); MK = mkCanvas(); SCR = mkCanvas();
  build(); layoutText();
  render(0);
  window.READY = true;
})();
