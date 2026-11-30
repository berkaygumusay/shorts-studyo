// "Yesterday" — intro page / cover. Watercolor Brush. 1080×1920, DUR 4 s.  (v2)
// Engine (mk, drawS, drawList, withSeed, easing, noise) is the demo's engine.js, copied to src/ with W/H changed.
// v2 adds a pigment layer on top of it: pooled wash edges, wet-in-wet blooms and backruns, granulation in the
// paper grain, soft wet glazes, dry-brush strokes with more flying white, and a blurred "memory" ghost under the mist.
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const Q = new URLSearchParams(location.search);
const SIG = Q.get('sig') !== '0';
window.DUR = 4; window.EV = [];

// ---------- palette (3–5 hues + ink; gold is the one accent: the morning light) ----------
const WALL = '#c9b59d', WALL2 = '#aba39b', FLOOR = '#c8a47c', WOOD = '#99653d', WOOD2 = '#6a4029',
  PIANO = '#5a3b2a', PIANO2 = '#3a2418', PSIDE = '#7a5238', BLUE = '#8aa0b5', BLUE2 = '#6b8299', BLUE3 = '#4f6680',
  SHADE = '#a3acb3', GOLD = '#e8b85e', GOLD2 = '#f0cf8a';

let PAPER_IMG, GRAIN, PAINT, pc, MK, GH, TD;
const mkCanvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
const G = {};                    // groups {wash, S, t0, t1, dir, cache}
let LIGHT = {}, PILL = [], TIDE = [], SHEETS = {};

// ---------- geometry ----------
const BY0 = 1120, BY1 = 1440, QT = 1205;                       // mattress back edge, front edge, quilt top
const bxl = y => 320 - (y - BY0) / (BY1 - BY0) * 105, bxr = y => 920 + (y - BY0) / (BY1 - BY0) * 105;
const headTop = x => 955 - Math.sin(clamp((x - 320) / 600) * Math.PI) * 48;
const P1 = { cx: 474, cy: 1128 }, P2 = { cx: 766, cy: 1130 };

// ---------- helpers ----------
const pathOf = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; };
function paperIn(c, path) { c.save(); c.clip(path); c.drawImage(PAPER_IMG, 0, 0); c.restore(); }   // reserved paper (never a white fill)
function ragged(pts, amp, f, seed) { return pts.map(([x, y], i) => [x + (vnoise(seed + i * f) - .5) * amp, y + (vnoise(seed + 50 + i * f) - .5) * amp]); }
function edgeRun(x0, y0, x1, y1, step) { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / step)), o = []; for (let i = 0; i < n; i++) o.push([lerp(x0, x1, i / n), lerp(y0, y1, i / n)]); return o; }
function blob(corners, amp, step, seed) { let P = []; for (let i = 0; i < corners.length; i++) { const a = corners[i], b = corners[(i + 1) % corners.length]; P = P.concat(edgeRun(a[0], a[1], b[0], b[1], step)); } return ragged(P, amp, .37, seed); }
function rcircle(cx, cy, r, seed, amp = .25, n = 44, sy = .8) { const P = []; for (let i = 0; i < n; i++) { const th = i / n * Math.PI * 2, rr = r * (1 + amp * (vnoise(seed + i * .8) - .5) * 2 + amp * .6 * (vnoise(seed + 40 + i * 2.7) - .5) * 2); P.push([cx + Math.cos(th) * rr, cy + Math.sin(th) * rr * sy]); } return P; }
function pillow(cx, cy, a, b, seed) {
  const pts = [];
  for (let i = 0; i < 64; i++) {
    const th = i / 64 * Math.PI * 2, c = Math.cos(th), s = Math.sin(th), r = 1 + .05 * (vnoise(seed + i * .35) - .5) * 2;
    const x = Math.sign(c) * Math.pow(Math.abs(c), .58) * a * r; let y = Math.sign(s) * Math.pow(Math.abs(s), .55) * b * r;
    y *= 1 - .12 * Math.pow(Math.abs(c), 6); if (s > 0) y *= 1 + .08 * (1 - Math.abs(c));
    pts.push([cx + x, cy + y]);
  }
  return pts;
}
function wash(c, pts, fill, a, passes = 3, jit = 4) {   // the demo's 3-pass jittered wash
  for (let p = 0; p < passes; p++) {
    c.beginPath(); pts.forEach(([x, y], i) => { const j = i % 3 === 0 ? jit : 0, xx = x + rnd(-j, j), yy = y + rnd(-j, j); i ? c.lineTo(xx, yy) : c.moveTo(xx, yy); });
    c.closePath(); c.globalAlpha = a / passes * 1.6; c.fillStyle = fill; c.fill();
  }
  c.globalAlpha = 1;
}
// ---------- pigment layer ----------
function bboxOf(pts, pad) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad)); x1 = Math.min(W, Math.ceil(x1 + pad)); y1 = Math.min(H, Math.ceil(y1 + pad));
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}
function layer(b) { const c = document.createElement('canvas'); c.width = b.w; c.height = b.h; const g = c.getContext('2d'); g.translate(-b.x, -b.y); return { c, g, b }; }
const PROBE = document.createElement('canvas').getContext('2d');
function inside(path, b) { for (let k = 0; k < 60; k++) { const x = b.x + rnd(.1, .9) * b.w, y = b.y + rnd(.1, .9) * b.h; if (PROBE.isPointInPath(path, x, y)) return [x, y]; } return [b.x + b.w / 2, b.y + b.h / 2]; }
function makeGrain() {          // paper tooth: pigment settles in the hollows (seeded, built once)
  const c = mkCanvas(), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
  withSeed(98, () => { for (let i = 0; i < W * H; i++) { const v = rnd(); d[i * 4 + 3] = v > .5 ? Math.round((v - .5) * 2 * 255) : 0; } });
  g.putImageData(im, 0, 0);
  const o = mkCanvas(), og = o.getContext('2d'); og.filter = 'blur(0.8px)'; og.drawImage(c, 0, 0); og.filter = 'none';
  // low-frequency mottle on top: pigment settles unevenly
  withSeed(99, () => { for (const [w, h, a] of [[14, 25, .5], [48, 85, .35]]) {
    const s = document.createElement('canvas'); s.width = w; s.height = h; const sg = s.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { sg.fillStyle = `rgba(0,0,0,${(rnd() ** 1.7 * a).toFixed(3)})`; sg.fillRect(x, y, 1, 1); }
    og.imageSmoothingQuality = 'high'; og.drawImage(s, 0, 0, W, H);
  } });
  return o;
}
function lift(T, amt) { if (amt <= 0) return; T.g.save(); T.g.setTransform(1, 0, 0, 1, 0, 0); T.g.globalCompositeOperation = 'destination-out'; T.g.globalAlpha = amt; T.g.drawImage(GRAIN, T.b.x, T.b.y, T.b.w, T.b.h, 0, 0, T.b.w, T.b.h); T.g.restore(); }
// a wash with real pigment behaviour: wet-in-wet drifts, backrun blooms, a pooled dark edge, granulation
function paintWash(c, pts, col, a, o = {}) {
  const b = bboxOf(pts, 40), T = layer(b), path = pathOf(pts);
  wash(T.g, pts, col, a, 3, o.jit ?? 4);
  for (let i = 0; i < (o.wet || 0); i++) {           // wet-in-wet: a darker charge drifts into the wet wash
    const [x, y] = inside(path, b), r = rnd(40, 110) * (o.wetR || 1);
    T.g.save(); T.g.globalCompositeOperation = 'source-atop'; T.g.filter = `blur(${(r * .4).toFixed(1)}px)`; T.g.globalAlpha = rnd(.3, .6) * (o.wetA ?? 1);
    T.g.fillStyle = o.wetCol || col; T.g.fill(pathOf(rcircle(x, y, r, rnd(0, 99), .3))); T.g.restore();
  }
  for (let i = 0; i < (o.blooms || 0); i++) {        // backruns: water pushed pigment out, a pale centre with a frilly dark rim
    const [x, y] = inside(path, b), B = pathOf(rcircle(x, y, rnd(26, 58) * (o.bloomR || 1), rnd(0, 99), .14, 90, .75));
    T.g.save(); T.g.globalCompositeOperation = 'destination-out'; T.g.globalAlpha = .3; T.g.fillStyle = '#000'; T.g.filter = 'blur(2px)'; T.g.fill(B); T.g.filter = 'none';
    T.g.globalCompositeOperation = 'source-atop'; T.g.globalAlpha = .5; T.g.strokeStyle = col; T.g.lineWidth = 2.2; T.g.filter = 'blur(1.2px)'; T.g.stroke(B); T.g.restore();
  }
  if (o.pool !== 0) {                                 // pooled edge: pigment collects where the wash dried
    const S = layer(b), R = layer(b); S.g.fillStyle = '#000'; S.g.fill(path);
    R.g.setTransform(1, 0, 0, 1, 0, 0); R.g.drawImage(S.c, 0, 0); R.g.globalCompositeOperation = 'destination-out'; R.g.filter = `blur(${o.poolR || 5}px)`; R.g.drawImage(S.c, 0, 0);
    R.g.filter = 'none'; R.g.globalCompositeOperation = 'source-in'; R.g.fillStyle = o.poolCol || col; R.g.fillRect(0, 0, b.w, b.h);
    T.g.save(); T.g.setTransform(1, 0, 0, 1, 0, 0); T.g.globalCompositeOperation = 'source-atop'; T.g.globalAlpha = o.pool ?? .8; T.g.drawImage(R.c, 0, 0); T.g.restore();
  }
  lift(T, o.gran ?? .38);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = o.op || 'source-over'; c.drawImage(T.c, b.x, b.y); c.restore();
}
// a soft wet-in-wet glaze (edges diffuse into damp paper)
function glow(c, pts, col, a, blur, o = {}) {
  const b = bboxOf(pts, blur * 3 + 30), T = layer(b);
  T.g.fillStyle = col; T.g.globalAlpha = a; T.g.fill(pathOf(pts)); T.g.globalAlpha = 1;
  lift(T, o.gran ?? .3);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.filter = `blur(${blur}px)`; c.globalCompositeOperation = o.op || 'source-over'; c.drawImage(T.c, b.x, b.y); c.restore();
}
// dry-brush stroke: thin body, strong broken bristles (flying white)
const dry = (pts, w, col, a, o = {}) => mk(pts, w, col, { prof: o.prof || 'brush', a, rib: o.rib ?? .38, nb: o.nb ?? 9, rough: o.rough ?? .28 });
const curve = (x0, y0, x1, y1, bend, n) => qcurve(x0, y0, x1, y1, bend, n || Math.max(6, Math.round(Math.hypot(x1 - x0, y1 - y0) / 26)));
function washCanvas(seed, fn) { const c = mkCanvas(), g = c.getContext('2d'); withSeed(seed, () => fn(g)); return c; }

// ---------- build (all strokes and washes under fixed seeds) ----------
function build() {
  // light: four sash panes thrown on the wall by a low sun from the upper left (window out of frame)
  const L = { x0: 330, x1: 640, y0: 724, y1: 990, mx: 485, my: 856, bar: 16, sk: 74 };
  const skAt = y => (y - L.y0) / (L.y1 - L.y0) * L.sk;
  const pane = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  LIGHT.panes = [pane(L.x0, L.y0, L.mx - L.bar / 2, L.my - L.bar / 2), pane(L.mx + L.bar / 2, L.y0, L.x1, L.my - L.bar / 2),
    pane(L.x0, L.my + L.bar / 2, L.mx - L.bar / 2, L.y1), pane(L.mx + L.bar / 2, L.my + L.bar / 2, L.x1, L.y1)]
    .map((p, k) => withSeed(80 + k, () => blob(p, 5, 18, 20 + k * 9)).map(([x, y]) => [x + skAt(y), y]));
  LIGHT.path = new Path2D(); for (const p of LIGHT.panes) LIGHT.path.addPath(pathOf(p));
  LIGHT.mask = mkCanvas(); { const m = LIGHT.mask.getContext('2d'); m.filter = 'blur(3px)'; m.fillStyle = '#000'; m.fill(LIGHT.path); m.filter = 'none'; }
  // the same light lying across the bed and the floor (a diagonal shaft)
  LIGHT.bed = [[352, QT + 4], [540, QT + 2], [735, BY1], [505, BY1]];
  LIGHT.drape = [[505, BY1], [735, BY1], [760, 1522], [528, 1524]];
  LIGHT.floor = [[540, 1540], [770, 1536], [905, 1712], [650, 1730]];
  LIGHT.glaze = washCanvas(85, c => {           // gold: wet-in-wet on the wall panes and across the bed, reaching the floor
    for (const p of LIGHT.panes) glow(c, p, GOLD, .5, 5, { gran: .25 });
    for (const p of LIGHT.panes) glow(c, ragged(p.slice(0, 24), 8, .4, 3), GOLD2, .35, 9);
    glow(c, LIGHT.bed, GOLD, .42, 22); glow(c, LIGHT.drape, GOLD, .34, 16); glow(c, LIGHT.floor, GOLD, .3, 26);
    glow(c, [[30, 860], [250, 856], [262, 1004], [40, 1006]], GOLD2, .22, 30);      // the same light catching the piano and its music
    glow(c, [[330, 720], [660, 716], [760, 1000], [380, 1000]], GOLD2, .14, 40);   // the room's warm haze around the light
  });

  // wall: light warm wash → cooler shadow glaze low and behind the bed → panes of light reserved
  G.wall = { t0: .15, t1: 1.3, dir: 'x',
    wash: washCanvas(10, c => {
      paintWash(c, blob([[-40, 742], [180, 700], [430, 690], [700, 712], [900, 694], [1120, 724], [1120, 1500], [-40, 1500]], 22, 26, 3), WALL, .5, { wet: 5, wetCol: '#b9a48b', blooms: 3, gran: .4, pool: .5 });
      glow(c, [[-40, 1150], [1120, 1140], [1120, 1500], [-40, 1500]], '#9f988f', .24, 30);          // cool shade low on the wall
      glow(c, [[860, 700], [1120, 700], [1120, 1500], [900, 1500]], '#a99c8c', .25, 50);           // the far corner, darker
      c.save(); c.globalCompositeOperation = 'destination-out'; c.drawImage(LIGHT.mask, 0, 0);   // reserve the light
      const tg = c.createLinearGradient(0, 690, 0, 780); tg.addColorStop(0, 'rgba(0,0,0,.7)'); tg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = tg; c.fillRect(0, 660, W, 120); c.restore();   // top edge melts into the paper
    }),
    S: withSeed(11, () => { const S = []; for (let i = 0; i < 5; i++) { const y = rnd(1040, 1480), x0 = rnd(-20, 300); S.push(dry(curve(x0, y, x0 + rnd(380, 640), y + rnd(-10, 10), rnd(-6, 6)), rnd(40, 56), i % 2 ? '#a99c8c' : WALL, .26)); } return S; }) };

  // upright piano at the left, beside the bed, seen a little from its right side
  G.piano = { t0: .4, t1: 1.45, dir: 'y',
    wash: washCanvas(20, c => {
      paintWash(c, blob([[-60, 808], [272, 806], [272, 1012], [-60, 1014]], 4, 20, 5), PIANO, .72, { wet: 3, wetCol: PIANO2, blooms: 1, gran: .32 });
      paintWash(c, blob([[-60, 1106], [264, 1106], [264, 1432], [-60, 1434]], 4, 20, 6), PIANO, .68, { wet: 3, wetCol: PIANO2, gran: .32 });
      paintWash(c, blob([[-24, 1150], [226, 1148], [228, 1388], [-22, 1390]], 4, 18, 7), PIANO2, .17, { gran: .3, pool: 1 });   // knee panel
      paintWash(c, blob([[-60, 1014], [266, 1014], [266, 1040], [-60, 1040]], 2, 18, 8), PIANO2, .85, { gran: .2, pool: .4 }); // fallboard
      paintWash(c, [[272, 806], [302, 822], [302, 1012], [318, 1020], [318, 1106], [302, 1108], [302, 1440], [272, 1446]], PSIDE, .7, { gran: .3, pool: .8 }); // side + arm
    }),
    S: withSeed(21, () => {
      const S = [];
      S.push(mk(curve(-60, 804, 308, 806, -2), 18, PIANO2, { prof: 'even', a: .9 }));                        // lid
      S.push(mk(curve(-60, 794, 300, 798, -1), 2.6, INK, { prof: 'tip', a: .65, nb: 0, rough: .4 }));
      S.push(mk(curve(-60, 1012, 268, 1012, 0), 3, '#8e6a50', { prof: 'even', a: .7, nb: 0 }));             // light catches the fallboard edge
      S.push(mk(curve(-60, 1100, 322, 1102, 1), 14, PIANO2, { prof: 'even', a: .9 }));                      // key slip
      S.push(mk(curve(268, 1022, 270, 1104, 0), 9, PIANO2, { prof: 'even', a: .9, nb: 0 }));                // key cheek
      S.push(mk(curve(-50, 1002, 250, 1000, 1), 7, '#6c4a34', { prof: 'even', a: .85, nb: 0 }));            // music-stand ledge
      S.push(mk(curve(-60, 1442, 306, 1444, 0), 16, PIANO2, { prof: 'even', a: .88 }));                     // plinth
      S.push(mk(curve(302, 824, 303, 1436, 1), 3, INK2, { prof: 'even', a: .55, nb: 0, rough: .4 }));      // ink edge of the side
      for (const x of [86, 116, 146]) S.push(mk(curve(x - 8, 1418, x + 8, 1418, 1, 4), 8, '#b08a46', { prof: 'leaf', a: .9, nb: 0 }));   // pedals
      return S;
    }) };
  // keys: a white-key run (paper) with black keys in twos and threes, and an open sheet of music on the stand
  SHEETS.keys = pathOf([[-60, 1042], [268, 1042], [270, 1094], [-60, 1094]]);
  SHEETS.desk = pathOf([[40, 878], [140, 870], [240, 878], [242, 998], [140, 992], [42, 998]]);
  G.pianoKeys = { t0: 1.1, t1: 1.6, dir: 'x',
    wash: washCanvas(23, c => { const kw = 19.5, x0 = -62; for (let i = 1; i < 17; i++) if ([1, 2, 4, 5, 6].includes(i % 7)) { const x = x0 + i * kw; wash(c, [[x - 5.5, 1043], [x + 5.5, 1043], [x + 5.5, 1073], [x - 5.5, 1074]], INK, .9, 2, .6); } }),
    S: withSeed(22, () => {
    const S = [], kw = 19.5, x0 = -62;
    for (let i = 1; i < 17; i++) { const x = x0 + i * kw; S.push(mk(curve(x, 1045, x, 1092, 0, 3), 1.3, '#958d84', { prof: 'even', a: .7, nb: 0, rough: .1 })); }
    S.push(mk(curve(-60, 1093, 270, 1093, 0), 2, '#8c8178', { prof: 'even', a: .6, nb: 0 }));            // front edge of the keys
    for (const [px0, px1] of [[50, 134], [146, 232]]) for (const sy of [896, 940]) {                       // two staves per page
      for (let l = 0; l < 5; l++) S.push(mk(curve(px0, sy + l * 5.5, px1, sy + l * 5.5 + (px0 < 140 ? -2 : 2), 0, 6), 1.1, '#8a837c', { prof: 'even', a: .6, nb: 0, rough: .1 }));
      for (let n = 0; n < 6; n++) { const x = px0 + 8 + n * (px1 - px0 - 14) / 6 + rnd(-2, 2), y = sy + rnd(0, 22); S.push(mk(curve(x - 2.5, y, x + 2.5, y - 1, 0, 3), 4.2, INK, { prof: 'leaf', a: .75, nb: 0, rough: .1 })); }
    }
    S.push(mk(curve(140, 872, 140, 992, 0, 6), 2.4, '#8d8178', { prof: 'even', a: .55, nb: 0 }));        // the book's gutter
    return S;
  }) };

  // floor
  G.floor = { t0: .6, t1: 1.5, dir: 'x',
    wash: washCanvas(30, c => {
      paintWash(c, blob([[-40, 1494], [1120, 1490], [1080, 1590], [960, 1700], [560, 1742], [160, 1712], [-40, 1610]], 22, 30, 11), FLOOR, .62, { wet: 4, wetCol: '#a9845d', blooms: 2, gran: .42, pool: .6 });
      glow(c, [[-40, 1494], [1120, 1490], [1120, 1540], [-40, 1544]], '#8f775f', .3, 10);        // contact shadow along the wall
    }),
    S: withSeed(31, () => {
      const S = [];
      S.push(mk(curve(-40, 1492, 1120, 1488, 0, 36), 5, '#857262', { prof: 'even', a: .55, nb: 0, rough: .35 }));   // skirting line
      for (let i = 0; i < 6; i++) { const y = 1560 + i * 26 + rnd(-6, 6), x0 = rnd(0, 420); S.push(dry(curve(x0, y, x0 + rnd(280, 520), y + rnd(-4, 4), rnd(-4, 4)), rnd(18, 26), '#b08b62', .3)); }
      return S;
    }) };

  // headboard: arched wooden panel, light falling across its upper part
  G.head = { t0: .65, t1: 1.4, dir: 'y',
    wash: washCanvas(40, c => {
      const top = []; for (let i = 0; i <= 30; i++) { const x = lerp(312, 928, i / 30); top.push([x, headTop(x)]); }
      paintWash(c, ragged(top.concat([[928, 1124], [312, 1124]]), 3, .5, 13), WOOD, .62, { wet: 4, wetCol: WOOD2, blooms: 2, gran: .36, pool: .9 });
      glow(c, [[320, 1060], [920, 1060], [920, 1124], [320, 1124]], WOOD2, .38, 14);          // shade behind the pillows
      c.save(); c.globalCompositeOperation = 'destination-out'; c.globalAlpha = .5; c.drawImage(LIGHT.mask, 0, 0); c.restore();   // light on the wood
    }),
    S: withSeed(41, () => {
      const S = [];
      for (let i = 0; i < 9; i++) {   // dry-brush grain along the arch: flying white
        const f = (i + .5) / 9, x0 = 318 + rnd(0, 120), x1 = 922 - rnd(0, 140), pts = [];
        for (let k = 0; k <= 18; k++) { const x = lerp(x0, x1, k / 18); pts.push([x, lerp(headTop(x) + 12, 1112, f) + rnd(-1.5, 1.5)]); }
        S.push(dry(pts, rnd(18, 24), i % 3 ? WOOD : WOOD2, rnd(.42, .55)));
      }
      const rail = []; for (let k = 0; k <= 20; k++) { const x = lerp(306, 934, k / 20); rail.push([x, headTop(x) - 4]); }
      S.push(mk(rail, 20, WOOD2, { prof: 'even', a: .9, rib: .7, nb: 7 }));                                  // arched top rail
      S.push(mk(rail.map(([x, y]) => [x, y - 9]), 3, INK2, { prof: 'tip', a: .6, nb: 0, rough: .4 }));        // its ink edge
      for (const x of [310, 930]) S.push(mk(curve(x, 932, x, 1150, 0, 10), 24, WOOD2, { prof: 'even', a: .88, rib: .7, nb: 7 }));   // posts
      S.push(mk(curve(321, 930, 323, 1146, 0, 8), 2.6, INK2, { prof: 'even', a: .5, nb: 0, rough: .4 }));
      return S;
    }) };

  // sheet + quilt: light wash → wet-in-wet shadow on the near side → light lifted out → dry-brush passes
  const QP = blob([[bxl(QT), QT], [bxr(QT), QT], [bxr(BY1), BY1], [bxl(BY1), BY1]], 7, 22, 14);
  const DP = []; for (let i = 0; i <= 24; i++) { const x = lerp(bxl(BY1) - 4, bxr(BY1) + 4, i / 24); DP.push([x, 1522 + Math.sin(i / 24 * Math.PI) * 7 + (vnoise(i * .9) - .5) * 8]); }
  G.bedFoot = pathOf([[bxl(QT) - 6, QT - 6], [bxl(BY1) - 8, BY1], [bxl(BY1) - 8, 1530], [330, 1530], [330, QT - 6]]);   // the part of the bed in front of the piano
  G.bed = { t0: .85, t1: 1.8, dir: 'x',
    wash: washCanvas(50, c => {
      glow(c, [[bxl(BY1) - 10, 1528], [bxr(BY1) + 10, 1524], [bxr(BY1), 1572], [bxl(BY1), 1578]], '#6f5c4b', .5, 9);   // shadow under the bed
      paintWash(c, QP, BLUE, .55, { wet: 6, wetCol: BLUE2, wetR: 1.1, blooms: 3, gran: .42, pool: .9, poolCol: BLUE3 });
      paintWash(c, ragged([[bxl(BY1) - 4, BY1], [bxr(BY1) + 4, BY1]].concat(DP.slice().reverse()), 5, .6, 15), BLUE2, .75, { wet: 3, wetCol: BLUE3, gran: .4, pool: .9, poolCol: BLUE3 });
      glow(c, [[bxl(1230), 1230], [bxl(1230) + 140, 1230], [bxl(BY1) + 110, BY1], [bxl(BY1), BY1]], BLUE3, .3, 18);   // near side in shade
      glow(c, LIGHT.bed, '#000', .75, 18, { op: 'destination-out', gran: 0 });                                         // the light lifts the blue
      glow(c, LIGHT.drape, '#000', .65, 12, { op: 'destination-out', gran: 0 });
    }),
    S: withSeed(51, () => {
      const S = [];
      for (const side of [-1, 1]) { const x0 = side < 0 ? bxl(BY0) + 4 : bxr(BY0) - 4, x1 = side < 0 ? bxl(QT) : bxr(QT); S.push(mk(curve(x0, BY0, x1, QT, side * -3, 6), 5, SHADE, { prof: 'even', a: .6, nb: 0 })); }
      for (let i = 0; i < 12; i++) {   // dry-brush passes across the quilt, following its perspective
        const y = QT + 22 + i * 18 + rnd(-4, 4), x0 = bxl(y) + 8 + rnd(0, 150), x1 = bxr(y) - 8 - rnd(0, 170);
        S.push(dry(curve(x0, y + rnd(-3, 3), x1, y + rnd(-5, 5), rnd(-6, 6)), rnd(26, 38), i % 3 ? BLUE : BLUE2, rnd(.42, .54)));
      }
      S.push(mk(curve(bxl(QT) - 2, QT + 6, bxr(QT) + 2, QT + 6, 4, 22), 22, BLUE2, { prof: 'even', a: .8, rib: .7, nb: 8 }));   // turned-down edge
      S.push(mk(curve(bxl(QT) - 2, QT - 4, bxr(QT) + 2, QT - 4, 4, 22), 2.4, BLUE3, { prof: 'tip', a: .55, nb: 0, rough: .4 }));
      S.push(mk(curve(bxl(BY1) - 4, BY1 + 2, bxr(BY1) + 4, BY1 + 2, -2, 22), 5, BLUE3, { prof: 'even', a: .7, nb: 0 }));        // bend line
      S.push(mk(curve(bxl(QT) - 3, QT, bxl(BY1) - 5, BY1, 2, 10), 3, INK2, { prof: 'tip', a: .55, nb: 0, rough: .4 }));         // ink edge, near side
      S.push(mk(curve(bxl(BY1) - 5, BY1 + 4, bxl(BY1) - 3, 1520, 0, 4), 3, INK2, { prof: 'tip', a: .5, nb: 0, rough: .4 }));
      for (const x of [bxl(BY1) + 10, bxr(BY1) - 10]) S.push(mk(curve(x, 1522, x + 2, 1576, 0, 5), 12, WOOD2, { prof: 'even', a: .85, nb: 0 }));   // legs
      return S;
    }) };
  // folds: each one a soft shadow stroke with a darker core on one side — brush strokes, not ruled lines
  G.folds = { t0: 1.4, t1: 2.05, S: withSeed(52, () => {
    const S = [];
    const F = [[380, 1250, 352, 1300, 344, 1372], [520, 1262, 500, 1318, 470, 1380], [650, 1240, 676, 1300, 664, 1366], [800, 1262, 830, 1318, 858, 1372], [900, 1236, 936, 1286, 972, 1330]];
    for (const [x0, y0, cx, cy, x1, y1] of F) {
      S.push(mk(qctrl(x0, y0, cx, cy, x1, y1, 12), 34, BLUE2, { prof: 'leaf', a: .26, rib: .9, nb: 0, rough: .35 }));        // soft shadow of the fold
      S.push(mk(qctrl(x0 + 8, y0 + 10, cx + 9, cy, x1 + 9, y1 - 10, 12), 7, BLUE3, { prof: 'leaf', a: .3, rib: .7, nb: 2, rough: .35 }));   // its crease
    }
    for (const x of [250, 410, 600, 770, 940]) S.push(mk(qctrl(x, 1448, x + 10, 1484, x + rnd(-4, 4), 1520, 8), 9, BLUE3, { prof: 'tip', a: .22, nb: 0, rough: .35 }));
    return S;
  }) };

  // pillows (reserved paper): cast shadows first, then the paper, then soft shading inside, a dent in the first
  PILL = [pillow(P1.cx, P1.cy, 152, 62, 3), pillow(P2.cx, P2.cy, 150, 62, 9)];
  PILL.paths = PILL.map(pathOf);
  PILL.cast = washCanvas(60, c => {
    for (const P of [P1, P2]) {
      glow(c, rcircle(P.cx + 12, P.cy + 58, 150, P.cx, .08, 40, .2), '#7f8b96', .68, 10);       // on the sheet
      glow(c, rcircle(P.cx + 18, P.cy - 30, 140, P.cx + 3, .06, 40, .35), WOOD2, .5, 9);          // on the headboard
    }
  });
  PILL.tint = washCanvas(62, c => {
    for (const [i, P] of [P1, P2].entries()) {
      glow(c, rcircle(P.cx + 20, P.cy + 34, 150, i * 7, .12, 40, .32), '#9fa8b0', .72, 14);        // underside in shade
      glow(c, rcircle(P.cx + 120, P.cy + 6, 40, i * 7 + 3, .2, 30, 1.2), '#a7aeb3', .4, 10);     // far ear
      glow(c, rcircle(P.cx - 60, P.cy - 30, 70, i * 7 + 5, .2, 30, .5), GOLD2, i ? .2 : .35, 14); // morning light on the top
    }
    glow(c, rcircle(P1.cx - 8, P1.cy + 2, 62, 11, .15, 40, .45), '#929ba4', .78, 9);                 // the hollow a head left
  });
  G.pillow = { t0: 1.35, t1: 2.15, S: withSeed(61, () => {
    const S = [];
    S.push(mk(qctrl(P1.cx - 66, P1.cy - 12, P1.cx - 8, P1.cy - 30, P1.cx + 56, P1.cy - 10, 10), 5, '#7f8a94', { prof: 'leaf', a: .5, nb: 0, rough: .3 }));   // rim of the hollow
    S.push(mk(qctrl(P1.cx - 50, P1.cy + 24, P1.cx, P1.cy + 34, P1.cx + 52, P1.cy + 22, 10), 10, '#c4c3bd', { prof: 'leaf', a: .35, nb: 0 }));
    for (const P of [P1, P2]) {
      S.push(mk(qctrl(P.cx + 20, P.cy + 60, P.cx + 120, P.cy + 58, P.cx + 150, P.cy + 12, 10), 4, '#6f7c88', { prof: 'tip', a: .5, nb: 0, rough: .35 }));   // shadow-side edge
      S.push(mk(qcurve(P.cx - 152, P.cy - 36, P.cx - 128, P.cy - 18, 4, 4), 7, SHADE, { prof: 'tip', a: .5, nb: 0 }));
      S.push(mk(qcurve(P.cx + 150, P.cy - 36, P.cx + 128, P.cy - 18, -4, 4), 7, SHADE, { prof: 'tip', a: .5, nb: 0 }));
    }
    return S;
  }) };

  // tide line: where the wet edge of the mist stopped (faint, broken, only where there was pigment)
  TIDE = withSeed(71, () => {
    const S = [];
    for (let y0 = 900; y0 < 1700; y0 += rnd(90, 170)) {
      const y1 = Math.min(1720, y0 + rnd(60, 140)), pts = [];
      for (let y = y0; y <= y1; y += 12) pts.push([edgeX(y, 1, 1) + rnd(-1, 1), y]);
      if (pts.length > 2) S.push(mk(pts, rnd(2, 3.2), rnd() < .6 ? '#8a7a6c' : '#7f8a93', { prof: 'leaf', a: rnd(.2, .34), nb: 0, rough: .5 }));
    }
    return S;
  });
}

// ---------- mist (the erasure) and the memory ghost ----------
function edgeX(y, k, p) {
  const fin = k ? 700 : 636, base = lerp(1200, fin, p);
  return base + (y - 1130) * .05 + Math.max(0, y - 1520) ** 1.5 * .02 + Math.max(0, 800 - y) ** 1.5 * .03 + (vnoise(y * .0042 + k * 7.3) - .5) * 64 + (vnoise(y * .018 + 3 + k) - .5) * 16;
}
function mistPath(k, p) {
  const P = new Path2D(); P.moveTo(1120, 660);
  for (let y = 660; y <= 1760; y += 8) P.lineTo(edgeX(y, k, p), y);
  P.lineTo(1120, 1760); P.closePath(); return P;
}
function mistMask(t) {          // erase strength field: a soft leading veil, then the wet front that stops through the pillow
  const m = MK.getContext('2d'); m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over'; m.globalAlpha = 1; m.filter = 'none'; m.clearRect(0, 0, W, H);
  let any = false;
  for (const [k, a, b, blur, a0, a1] of [[0, 2.45, 3.4, 26, .3, .35], [1, 2.65, 3.7, 6, .8, .98]]) {
    const p = eio(seg(t, a, b)); if (p <= 0) continue; any = true;
    const x0 = edgeX(1130, k, p), g = m.createLinearGradient(x0, 0, x0 + 420, 0); g.addColorStop(0, `rgba(0,0,0,${a0})`); g.addColorStop(1, `rgba(0,0,0,${a1})`);
    m.filter = `blur(${blur}px)`; m.fillStyle = g; m.fill(mistPath(k, p)); m.filter = 'none';
  }
  m.clearRect(0, 0, W, 655);
  return any;
}

// ---------- group drawing: wash wiped in with a wavy brush edge, then strokes; finished groups cached ----------
function wipePath(dir, q, seed) {
  const P = new Path2D();
  if (dir === 'x') { const X = y => lerp(-160, W + 160, q) + (vnoise(y * .008 + seed) - .5) * 150; P.moveTo(-10, 0); for (let y = 0; y <= H; y += 20) P.lineTo(X(y), y); P.lineTo(-10, H); }
  else { const Y = x => lerp(600, 1760, q) + (vnoise(x * .01 + seed) - .5) * 90; P.moveTo(0, -10); for (let x = 0; x <= W; x += 20) P.lineTo(x, Y(x)); P.lineTo(W, -10); }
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
const layerA = (c, img, a) => { if (a <= 0) return; c.globalAlpha = a; c.drawImage(img, 0, 0); c.globalAlpha = 1; };
// ---------- text ----------
const HEADER = 'PLAK ARKASI · No. 001';   // typed in caps on purpose (toUpperCase would give I, not İ)
// IM FELL's figures are old-style only (001 reads as "ooı"), so the number is set in Cinzel's lining figures
// The künye (2026-11-17, brand/kimlik/seri.json "block-bottom"): no line at the top any more. This poster has no narration block, so the
// quiet line sits where the films' block bottom edge is (baseline y 1490 = 1516 − inset 26, size 24), centred, muted, letter-spaced.
const HSEG = [['PLAK ARKASI · No. ', '400 24px "Fell Roman"'], ['001', '500 20px "Cinzel"']];
const BYLINE = 'The Beatles · 1965';
const TXT = {};   // measured boxes
function layoutText() {
  ctx.save();
  ctx.font = '400 24px "Fell Roman"'; ctx.letterSpacing = '5px';
  TXT.header = { x: 540, y: 1490, size: 24, seg: [] };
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
    HSEG.forEach(([txt, f], i) => { inked(txt, x, h.y, f, seg(t, .1, 1.0), { ls: '5px', size: 24, col: INK2, a: .6, halo: 8, span }); x += h.seg[i]; });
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
function paint(t) {               // everything painted, as one transparent pigment layer
  pc.setTransform(1, 0, 0, 1, 0, 0); pc.globalAlpha = 1; pc.globalCompositeOperation = 'source-over'; pc.filter = 'none'; pc.clearRect(0, 0, W, H);
  const gl = ss(seg(t, 1.45, 2.3));
  grp(pc, G.wall, t);
  grp(pc, G.floor, t);
  grp(pc, G.piano, t);
  if (t >= G.piano.t0 + .5) { paperIn(pc, SHEETS.keys); paperIn(pc, SHEETS.desk); }
  grp(pc, G.pianoKeys, t);
  grp(pc, G.head, t);
  { const p = seg(t, G.bed.t0, G.bed.t1); if (p > 0) {   // the bed hides the piano: repaint what is behind it (paper, wall, floor)
    pc.save(); if (p < 1) pc.clip(wipePath(G.bed.dir, eio(seg(p, 0, .6)), G.bed.t0 * 10)); pc.clip(G.bedFoot);
    pc.drawImage(PAPER_IMG, 0, 0); pc.drawImage(G.wall.wash, 0, 0); pc.drawImage(G.floor.wash, 0, 0); pc.restore(); } }
  grp(pc, G.bed, t);
  grp(pc, G.folds, t);
  layerA(pc, LIGHT.glaze, gl * .95);                                        // morning light: wall panes, across the bed, on the floor
  layerA(pc, PILL.cast, ss(seg(t, 1.2, 1.8)));
  if (t >= G.head.t0 + .2) for (const p of PILL.paths) paperIn(pc, p);
  const pt = ss(seg(t, 1.3, 2.0)); if (pt > 0) for (const p of PILL.paths) { pc.save(); pc.clip(p); layerA(pc, PILL.tint, pt); pc.restore(); }
  grp(pc, G.pillow, t);
}
function render(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  paint(t);
  ctx.drawImage(PAPER_IMG, 0, 0);
  ctx.drawImage(PAINT, 0, 0);
  if (mistMask(t)) {
    const g = GH.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    g.filter = 'blur(5px)'; g.drawImage(PAINT, 0, 0); g.filter = 'none';              // the memory: the same picture, softened
    g.globalCompositeOperation = 'destination-in'; g.drawImage(MK, 0, 0); g.globalCompositeOperation = 'source-over';
    const m = MK.getContext('2d'); m.globalCompositeOperation = 'source-in'; m.drawImage(PAPER_IMG, 0, 0); m.globalCompositeOperation = 'source-over';
    ctx.drawImage(MK, 0, 0);                                                            // paper washes the picture away…
    layerA(ctx, GH, .27);                                                               // …and a faint, soft ghost stays
  }
  const d = ss(seg(t, 3.3, 3.95));
  if (d > 0) {
    const g = TD.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
    for (const s of TIDE) drawS(g, s, 1);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(PAINT, 0, 0); g.globalCompositeOperation = 'source-over';
    layerA(ctx, TD, d);
  }
  drawText(t);
}
window.render = render;

(async () => {
  PAPER_IMG = new Image(); PAPER_IMG.src = 'src/paper.jpg'; await PAPER_IMG.decode();
  await document.fonts.load('400 24px "Fell Roman"', HEADER); await document.fonts.load('500 20px "Cinzel"', '001');
  await document.fonts.load('400 200px "Fell Italic"', 'Yesterday The Beatles 1965');
  PAINT = mkCanvas(); pc = PAINT.getContext('2d'); MK = mkCanvas(); GH = mkCanvas(); TD = mkCanvas();
  GRAIN = makeGrain();
  build(); layoutText();
  render(0);
  window.READY = true;
})();
