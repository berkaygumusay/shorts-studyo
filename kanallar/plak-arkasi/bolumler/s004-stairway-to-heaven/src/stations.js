// stations.js · what stands beside the stair, in glass: the lady at the foot, the instruments under the first flight, the record,
// the other road (a green path to a tree), the drum (halfway up = the fourth minute), the hearth with the two musicians.
// Every function draws in world units through an LPass; `L(key)` returns the light colour of a part (or null = unlit).
// Figures are secular court figures: no halo, no veil-and-mantle, no religious attribute. No likeness of any real person.
import { COL, smooth, poly, circle, ellipse, brush, INK } from './glass.js';
import { lerp, clamp } from './lib.js';

const FLESH = '#a8775c',   // flesh darker than you think (STYLE §3), or a backlit face burns white
      HAIR = '#5a3a1e', HAIR2 = '#8a5a2a';
const capsule = (ax, ay, bx, by, wa, wb = wa) => {   // a limb: rounded slab from a to b
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  return smooth([[ax + nx * wa, ay + ny * wa], [bx + nx * wb, by + ny * wb], [bx + dx / l * wb * .9, by + dy / l * wb * .9], [bx - nx * wb, by - ny * wb], [ax - nx * wa, ay - ny * wa], [ax - dx / l * wa * .8, ay - dy / l * wa * .8]]);
};
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

// a face in grisaille, 3/4 to the right (dir 1) or left (dir −1), painted boldly so it reads at phone size (STYLE §2 faces):
// almond eyes with heavy upper lids and big dark pupils (the far eye smaller, by the far cheek), a brow that flows into the nose,
// a mouth and a jaw shade. Expression lives in the brows and the mouth (moods are face-piece swaps, never morphs):
// calm · proud (brow arched high, chin up, a thin closed smile) · smile · write (eyes cast down to the paper) · play (eyes closed).
function face(g, x, y, r, dir, mood = 'calm') {
  const e = (dx, dy) => [x + dx * r * dir, y + dy * r];
  const down = mood === 'write' ? .1 : 0, shut = mood === 'play';
  g.fillStyle = 'rgba(70,36,18,.22)'; g.beginPath(); g.ellipse(...e(-.42, .12), r * .42, r * .62, 0, 0, 7); g.fill();     // far-cheek mat (modelling)
  // brows: one stroke over the near eye flowing into the nose; a short one over the far eye
  const bh = mood === 'proud' ? -.1 : 0;
  brush(g, [e(.02, -.38 + bh), e(.3, -.52 + bh * 1.4), e(.58, -.44 + bh), e(.64, -.3)], r * .2, { w0: .35, w1: .5 });
  brush(g, [e(-.5, -.36 + bh), e(-.3, -.46 + bh * 1.2), e(-.1, -.4 + bh)], r * .15, { w0: .3, w1: .4 });
  brush(g, [e(.64, -.3), e(.7, -.02), e(.86, .16), e(.68, .24)], r * .14, { w0: .5, w1: .35 });                            // nose
  const eye = (cx, cy, w, h) => {   // almond, heavy upper lid, big pupil
    const [ex, ey] = e(cx, cy + down);
    g.fillStyle = 'rgba(246,238,220,.55)'; g.beginPath(); g.ellipse(ex, ey, w, h, 0, 0, 7); g.fill();
    if (shut) { brush(g, [[ex - w, ey], [ex, ey + h * .5], [ex + w, ey]], r * .1, { w0: .4, w1: .4 }); return; }
    g.fillStyle = 'rgba(22,12,6,1)'; g.beginPath(); g.arc(ex + w * .25 * dir, ey + h * .15 + down * r * .2, h * 1.05, 0, 7); g.fill();
    brush(g, [[ex - w * 1.1, ey + h * .2], [ex - w * .2, ey - h * 1.3], [ex + w * 1.1, ey - h * .1]], r * .11, { w0: .5, w1: .3 });   // upper lid
    brush(g, [[ex - w * .8, ey + h * .6], [ex + w * .6, ey + h * .9]], r * .05, { w0: .4, w1: .4, color: 'rgba(44,26,12,.6)' });     // lower lid
  };
  eye(.32, -.17, r * .24, r * .12); eye(-.3, -.15, r * .17, r * .1);
  if (mood === 'proud') brush(g, [e(.18, .48), e(.42, .44), e(.62, .38)], r * .1, { w0: .3, w1: .2 });          // thin closed smile, one corner up
  else if (mood === 'smile') brush(g, [e(.1, .4), e(.36, .52), e(.62, .38)], r * .12, { w0: .3, w1: .3 });
  else brush(g, [e(.16, .46), e(.56, .46)], r * .1, { w0: .4, w1: .4 });
  g.fillStyle = 'rgba(150,40,30,.35)'; g.beginPath(); g.ellipse(...e(.36, .55), r * .14, r * .05, 0, 0, 7); g.fill();          // lower lip
  brush(g, [e(-.62, .2), e(-.36, .7), e(.16, .86), e(.5, .74)], r * .09, { color: 'rgba(52,30,14,.5)' });                     // jaw shade
}

// ---------- the lady ----------
// feet at (x, y), height h, facing right. st: { reach 0..1 (arm offering a coin), coin true/false, mood, gold: 0..6 gold pieces in her arms }
export function lady(P, x, y, h, st = {}, L = () => null) {
  const k = h / 330, X = (px) => x + px * k, Y = (py) => y + py * k, pt = (px, py, c) => c ? [X(px), Y(py), 1] : [X(px), Y(py)];
  const lit = L('lady'), litG = L('ladyGold') || lit;
  // the train and the skirt
  P.piece(smooth([pt(-22, -190), pt(24, -190), pt(40, -110), pt(62, -10), pt(58, 0, 1), pt(-60, 0, 1), pt(-104, 2, 1), pt(-86, -18), pt(-46, -80), pt(-30, -150)]), COL.ruby, { id: 3001, lead: 6, matW: 14, wash: .12, light: lit, paint: g => {
    for (const [a, b] of [[-14, -40], [4, -6], [20, 34], [-2, -70]]) brush(g, [[X(a * .3), Y(-180)], [X(a * .7), Y(-100)], [X(b), Y(-8)]], 3.4 * k, { w0: .2, w1: .5 });
    for (const [a, b] of [[-6, -36], [12, 18]]) { g.strokeStyle = g.__col; g.lineWidth = 2.2 * k; g.beginPath(); g.moveTo(X(a * .4 + 5), Y(-170)); g.quadraticCurveTo(X(a + 8), Y(-90), X(b + 6), Y(-12)); g.stroke(); }
  } });
  // hanging sleeve of the far arm (murrey, long, medieval)
  P.piece(smooth([pt(-14, -256), pt(-30, -240), pt(-44, -150), pt(-36, -96), pt(-20, -104), pt(-14, -180)]), COL.purple, { id: 3002, lead: 5, matW: 9, light: lit });
  // bodice
  P.piece(smooth([pt(-20, -268), pt(20, -268), pt(24, -190, 1), pt(-22, -190, 1)]), COL.ruby2, { id: 3003, lead: 5, matW: 8, light: lit, paint: g => brush(g, [[X(-10), Y(-262)], [X(0), Y(-250)], [X(10), Y(-262)]], 2 * k) });
  // girdle and purse
  P.piece(smooth([pt(-24, -196, 1), pt(26, -196, 1), pt(26, -184, 1), pt(-24, -184, 1)]), COL.gold, { id: 3004, lead: 4, mat: false, light: litG });
  P.piece(smooth([pt(20, -186), pt(34, -180), pt(38, -150), pt(26, -138), pt(14, -150), pt(14, -176)]), COL.gold2, { id: 3005, lead: 4, matW: 6, light: litG, paint: g => brush(g, [[X(18), Y(-172)], [X(34), Y(-172)]], 1.8 * k) });
  // the near arm: shoulder (14,−258); reach rotates the whole arm from hanging to offering forward and up
  const ra = lerp(.2, -1.35, clamp(st.reach ?? 0)), sh = [14, -258];
  const elb = [sh[0] - Math.sin(ra) * 70, sh[1] + Math.cos(ra) * 70], fa = ra - .35 * clamp(st.reach ?? 0), hand = [elb[0] - Math.sin(fa) * 62, elb[1] + Math.cos(fa) * 62];
  P.piece(capsule(X(sh[0]), Y(sh[1]), X(elb[0]), Y(elb[1]), 13 * k, 11 * k), COL.ruby2, { id: 3006, lead: 4.5, matW: 7, light: lit });
  P.piece(capsule(X(elb[0]), Y(elb[1]), X(hand[0]), Y(hand[1]), 10 * k, 8 * k), COL.purple, { id: 3007, lead: 4.5, matW: 6, light: lit });
  P.piece(circle(X(hand[0] - Math.sin(fa) * 10), Y(hand[1] + Math.cos(fa) * 10), 9 * k), FLESH, { id: 3008, lead: 3.5, mat: false, light: lit });
  if (st.coin) P.piece(circle(X(hand[0] - Math.sin(fa) * 24), Y(hand[1] + Math.cos(fa) * 24 - 4), 11 * k), COL.gold2, { id: 3009, lead: 3.5, mat: false, light: L('coin') || litG, paint: g => { g.strokeStyle = 'rgba(80,44,10,.6)'; g.lineWidth = 1.6 * k; g.beginPath(); g.arc(X(hand[0] - Math.sin(fa) * 24), Y(hand[1] + Math.cos(fa) * 24 - 4), 6 * k, 0, 7); g.stroke(); } });
  // the gold she holds (s5b): pieces slide into the crook of the far arm, one per beat
  const n = st.gold || 0;
  for (let i = 0; i < Math.ceil(n); i++) {
    const u = clamp(n - i), gx = -18 + (i % 3) * 16 - 4, gy = -214 - Math.floor(i / 3) * 16 - (i % 2) * 4, from = [gx + 120, gy - 80];
    const cx = lerp(from[0], gx, u), cy = lerp(from[1], gy, u);
    P.piece(i % 2 ? circle(X(cx), Y(cy), 12 * k) : poly([pt(cx - 13, cy + 8), pt(cx - 7, cy - 11), pt(cx + 11, cy - 10), pt(cx + 14, cy + 7)]), i % 3 === 1 ? COL.gold2 : COL.gold, { id: 3030 + i, lead: 3.5, mat: false, light: litG });
  }
  // neck, necklace, head, hair in a gold net at the sides (a court lady, no veil)
  P.piece(smooth([pt(-6, -290), pt(8, -290), pt(9, -266, 1), pt(-8, -266, 1)]), FLESH, { id: 3010, lead: 3.5, mat: false, light: lit });
  for (let i = 0; i < 7; i++) { const a = Math.PI * (.15 + i / 6 * .7); P.piece(circle(X(Math.cos(a) * 15), Y(-272 + Math.sin(a) * 6), 3 * k), COL.white, { id: 3040 + i, lead: 2, mat: false, light: litG }); }
  const hx = 4, hy = -312, tilt = st.mood === 'proud' ? -.12 : 0;
  P.save(); P.translate(X(hx), Y(hy)); P.rotate(tilt); P.translate(-X(hx), -Y(hy));
  P.piece(ellipse(X(hx - 16), Y(hy - 2), 15 * k, 19 * k), HAIR2, { id: 3011, lead: 4, matW: 5, light: lit, paint: g => { g.strokeStyle = 'rgba(40,24,8,.65)'; g.lineWidth = 1.4 * k; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(X(hx - 30), Y(hy + i * 6)); g.lineTo(X(hx - 2), Y(hy + i * 6 + 8)); g.stroke(); g.beginPath(); g.moveTo(X(hx - 30), Y(hy + i * 6 + 8)); g.lineTo(X(hx - 2), Y(hy + i * 6)); g.stroke(); } } });
  P.piece(smooth([pt(hx - 18, hy - 6), pt(hx - 8, hy - 26), pt(hx + 14, hy - 24), pt(hx + 24, hy - 4), pt(hx + 22, hy + 16), pt(hx + 8, hy + 28), pt(hx - 10, hy + 22)]), FLESH, { id: 3012, lead: 4, matW: 6, light: lit, paint: g => face(g, X(hx + 4), Y(hy + 2), 22 * k, 1, st.mood || 'proud') });
  P.piece(smooth([pt(hx - 22, hy - 10), pt(hx - 14, hy - 34), pt(hx + 10, hy - 36), pt(hx + 22, hy - 24), pt(hx + 2, hy - 22), pt(hx - 10, hy - 14)]), HAIR, { id: 3013, lead: 4, matW: 5, light: lit });
  P.piece(smooth([pt(hx - 20, hy - 30, 1), pt(hx + 18, hy - 32, 1), pt(hx + 18, hy - 26, 1), pt(hx - 20, hy - 24, 1)]), COL.gold, { id: 3014, lead: 3, mat: false, light: litG });   // a thin gold fillet in the hair (not a crown)
  P.restore();
}

// a gold coin laid on a step (s3a): a disc of gold glass with a grisaille rim and a stamped dot (no lettering)
export function coin(P, x, y, L = () => null) {
  P.piece(ellipse(x, y, 13, 9), COL.gold2, { id: 3020 + Math.round(x + y), lead: 3.5, mat: false, light: L('coin'), paint: g => {
    g.strokeStyle = 'rgba(80,44,10,.7)'; g.lineWidth = 1.8; g.beginPath(); g.ellipse(x, y, 8, 5.5, 0, 0, 7); g.stroke(); g.fillStyle = 'rgba(80,44,10,.6)'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } });
}

// ---------- the instruments at the foot (s4a): an acoustic guitar and two recorders ----------
export function instruments(P, x, y, s, L = () => null) {
  const lg = L('guitar'), lr = L('recorder');
  P.save(); P.translate(x, y); P.rotate(-.42); P.scale(s);
  // guitar: two-bulge body, sound hole, bridge, long neck, headstock
  P.piece(smooth([[-120, 0], [-104, -34], [-70, -42], [-44, -26], [-20, -30], [8, -44], [40, -34], [50, 0], [40, 34], [8, 44], [-20, 30], [-44, 26], [-70, 42], [-104, 34]]), '#b77a2c', { id: 3201, lead: 5.5, matW: 10, light: lg, paint: g => {
    g.fillStyle = 'rgba(30,16,6,.92)'; g.beginPath(); g.arc(-18, 0, 13, 0, 7); g.fill(); g.strokeStyle = 'rgba(30,16,6,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(-18, 0, 18, 0, 7); g.stroke();
    brush(g, [[-86, -14], [-86, 14]], 5, { w0: .7, w1: .7 });
    g.strokeStyle = g.__col; g.lineWidth = 3; g.beginPath(); g.moveTo(-100, -22); g.quadraticCurveTo(-80, -36, -56, -30); g.stroke();
  } });
  P.piece(smooth([[44, -8, 1], [210, -6, 1], [210, 6, 1], [44, 8, 1]]), COL.brown, { id: 3202, lead: 4.5, mat: false, light: lg, paint: g => { g.strokeStyle = 'rgba(240,230,200,.5)'; g.lineWidth = 1; for (const d of [-3, 0, 3]) { g.beginPath(); g.moveTo(-86, d); g.lineTo(210, d * .6); g.stroke(); } } });
  P.piece(smooth([[208, -10, 1], [250, -14, 1], [254, 14, 1], [208, 10, 1]]), '#6b4520', { id: 3203, lead: 4, mat: false, light: lg });
  P.restore();
  for (const [i, dx, dy, a] of [[0, -20, 64, -.18], [1, 30, 84, -.12]]) {   // two recorders, side by side, slanted (never crossed)
    P.save(); P.translate(x + dx, y + dy); P.rotate(a); P.scale(s);
    P.piece(smooth([[-150, -9, 1], [110, -8, 1], [140, -14, 1], [146, 0, 1], [140, 14, 1], [110, 8, 1], [-150, 9, 1], [-160, 0, 1]]), i ? '#e2d8b6' : '#cfc29a', { id: 3210 + i, lead: 4.5, matW: 5, light: lr, paint: g => {
      g.fillStyle = 'rgba(30,18,8,.85)'; for (let h = 0; h < 7; h++) { g.beginPath(); g.arc(-110 + h * 26, 0, 3.6, 0, 7); g.fill(); }
      g.fillRect(-152, -3, 12, 6); brush(g, [[-126, -6], [-126, 6]], 2.4);
    } });
    P.restore();
  }
}

// ---------- the record (s2a, s2b): a blank sleeve, a disc sliding out with a blank label; four small marks below ----------
export function record(P, x, y, s, st = {}, L = () => null) {
  const slide = st.slide ?? 0, spin = st.spin ?? 0, ls = L('sleeve'), ld = L('disc');
  const S = 132 * s, dx = x - 30 * s, dy = y - slide * 150 * s;   // the disc is drawn out of the sleeve's open top
  // the disc first (behind the sleeve): dark glass, grooves as grisaille rings, a white blank label
  P.save(); P.translate(dx, dy); P.rotate(spin);
  P.piece(circle(0, 0, S * .9), '#3a3060', { id: 3301, lead: 6, mat: false, light: ld, paint: g => { g.strokeStyle = 'rgba(200,200,230,.13)'; g.lineWidth = 1.4 * s; for (let r = S * .38; r < S * .86; r += 7 * s) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 6 * s; g.beginPath(); g.arc(0, 0, S * .66, -.9, -.4); g.stroke(); } });
  P.piece(circle(0, 0, S * .32), COL.white, { id: 3302, lead: 4.5, mat: false, light: L('label') || ld });
  P.piece(circle(0, 0, S * .05), '#1a1a22', { id: 3303, lead: 2.5, mat: false });
  P.restore();
  // the sleeve: a square of white glass with nothing written on it (the album's name was not on its cover)
  P.piece(smooth([[x - S - 30 * s, y - S, 1], [x + S - 30 * s, y - S, 1], [x + S - 30 * s, y + S, 1], [x - S - 30 * s, y + S, 1]]), '#b4b8b0', { id: 3304, lead: 6.5, matW: 18, matA: 1.1, wash: .1, light: ls, paint: g => {
    g.strokeStyle = 'rgba(52,30,14,.35)'; g.lineWidth = 2 * s; g.strokeRect(x - S * .86 - 30 * s, y - S * .86, S * 1.72, S * 1.72);
  } });
  // four small roundels on the wall below the sleeve: they light one per beat (the fourth album)
  for (let i = 0; i < 4; i++) { const cx = x - 30 * s + (i - 1.5) * 46 * s, cy = y + S + 54 * s;
    P.piece(circle(cx, cy, 15 * s), i === 3 ? COL.white : COL.gold, { id: 3310 + i, lead: 4, mat: false, light: L('mark' + i) }); }
}

// ---------- the other road (s3b): a green path leaving the stair from the left landing, up to a tree ----------
export function otherRoad(P, st = {}, L = () => null) {
  const n = st.stones ?? 5, tk = st.tree ?? 1, lp = L('road'), lt = L('tree');
  // the path: five flat stones of green glass winding up the left side from the landing at y 2100
  const stones = [[-206, 2056], [-196, 1990], [-216, 1928], [-198, 1868], [-212, 1812]];
  stones.forEach(([sx, sy], i) => { const k = clamp(n - i); if (k <= 0) return; const dy = (1 - k) * 60;   // each stone slides up out of the landing along its lead
    P.piece(smooth([[sx - 36, sy + 14 + dy], [sx - 20, sy - 12 + dy], [sx + 26, sy - 14 + dy], [sx + 40, sy + 8 + dy], [sx + 16, sy + 20 + dy]]), i % 2 ? COL.green : COL.olive, { id: 3401 + i, lead: 4.5, matW: 7, light: lp }); });
  // the tree at the end of the path: trunk, three leaf masses (green), a pale sky disc behind (no sun face)
  {   // the tree is always there in the glass (unlit until the road reaches it): glass appears by being lit, never by growing
    P.piece(circle(-170, 1660, 96), '#9cc0d8', { id: 3410, lead: 5, mat: false, light: lt });
    P.piece(smooth([[-176, 1790, 1], [-162, 1790, 1], [-160, 1700], [-150, 1680], [-170, 1676], [-182, 1700]]), COL.brown, { id: 3411, lead: 4, mat: false, light: lt });
    for (const [i, cx, cy, r] of [[0, -200, 1660, 46], [1, -142, 1652, 44], [2, -172, 1612, 50]]) P.piece(smooth([[cx, cy - r], [cx + r * .8, cy - r * .5], [cx + r, cy + r * .3], [cx + r * .3, cy + r * .8], [cx - r * .6, cy + r * .7], [cx - r, cy]]), i === 2 ? COL.green2 : COL.green, { id: 3412 + i, lead: 5, matW: 9, light: lt, paint: g => { for (let k = 0; k < 4; k++) brush(g, [[cx - 20 + k * 12, cy + 4], [cx - 14 + k * 12, cy - 10]], 2, { color: 'rgba(16,40,12,.5)' }); } });
  }
}

// ---------- the drum (s4b), halfway up the stair: the drums come in after the fourth minute of eight ----------
export function drum(P, x, y, s, st = {}, L = () => null) {
  const ld = L('drum'), hit = st.hit ?? 0;
  P.save(); P.translate(x, y); P.scale(s);
  P.piece(smooth([[-92, -40, 1], [92, -40, 1], [92, 54, 1], [-92, 54, 1]]), COL.ruby, { id: 3501, lead: 6, matW: 12, light: ld, paint: g => {   // the shell, with the zigzag of the tension cords
    g.strokeStyle = 'rgba(250,236,200,.75)'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 8; i++) { const xx = -88 + i * 22; g.lineTo(xx, i % 2 ? 46 : -32); } g.stroke(); } });
  for (const yy of [-48, 54]) P.piece(smooth([[-98, yy - 8, 1], [98, yy - 8, 1], [98, yy + 8, 1], [-98, yy + 8, 1]]), COL.gold, { id: 3502 + (yy > 0 ? 1 : 0), lead: 4, mat: false, light: ld });
  P.piece(ellipse(0, -56, 96, 24), COL.white, { id: 3504, lead: 5, mat: false, light: L('drumhead') || ld });
  for (const [i, sx] of [[0, -40], [1, 40]]) { const a = (i ? -1 : 1) * (.55 - .35 * hit);   // two sticks, lifted, then striking on the hit
    P.piece(capsule(sx + Math.sin(a) * 120 * (i ? -1 : 1) * -1, -66 - Math.cos(a) * 120, sx, -66, 5, 7), '#e8c98a', { id: 3505 + i, lead: 3.5, mat: false, light: ld }); }
  P.restore();
}

// ---------- the hearth (s5a): an evening by the fire; one plays an acoustic guitar, the other writes on paper ----------
// st: { fire 0..1 (flame phase), strum 0..1, lines 0..n (grisaille scribble lines on the paper, never letters) }
export function hearth(P, x, y, s, st = {}, L = () => null) {
  const lf = L('fire'), lh = L('hearth'), lp = L('players');
  P.save(); P.translate(x, y); P.scale(s);
  // the fireplace: a stone hood and jambs (pale grey glass), the dark firebox, flames of amber and orange (the story's own light)
  P.piece(smooth([[-110, -150, 1], [40, -150, 1], [40, -126, 1], [20, -120, 1], [20, 40, 1], [-90, 40, 1], [-90, -120, 1], [-110, -126, 1]]), '#a9b0a6', { id: 3601, lead: 6, matW: 12, light: lh, paint: g => { g.strokeStyle = 'rgba(52,40,30,.4)'; g.lineWidth = 2; for (let r = 0; r < 6; r++) { g.beginPath(); g.moveTo(-90, -110 + r * 26); g.lineTo(20, -110 + r * 26); g.stroke(); } } });
  P.piece(smooth([[-70, -96, 1], [0, -96, 1], [0, 40, 1], [-70, 40, 1]]), '#3a2418', { id: 3602, lead: 5, mat: false, light: lh });
  const ph = st.fire ?? 0, fl = (i, h) => { const j = Math.floor(ph * 3 + i) % 3; return h * (1 + (j - 1) * .14); };
  for (const [i, fx, w, h, col] of [[0, -50, 22, 70, '#e0601e'], [1, -22, 26, 92, '#f08a22'], [2, -36, 18, 56, '#f6c040']]) {
    const hh = fl(i, h); P.piece(smooth([[fx - w, 36, 1], [fx - w * .7, 36 - hh * .5], [fx - w * .1, 36 - hh], [fx + w * .5, 36 - hh * .55], [fx + w, 36, 1]]), col, { id: 3610 + i, lead: 4, mat: false, light: lf });
  }
  P.piece(smooth([[-74, 36, 1], [4, 36, 1], [4, 44, 1], [-74, 44, 1]]), COL.brown, { id: 3615, lead: 4, mat: false, light: lh });   // a log
  // the guitar player, seated on a low bench to the right of the fire, turned toward it (long dark hair, green tunic). No likeness.
  const strum = st.strum ?? 0;
  P.piece(smooth([[58, 52, 1], [160, 52, 1], [160, 64, 1], [58, 64, 1]]), COL.brown, { id: 3620, lead: 4.5, mat: false, light: lp });   // bench
  // long hair first (only the crown and the back fall: the face stays open, no hood)
  P.piece(smooth([[70, -100], [84, -114], [104, -112], [116, -94], [120, -62], [122, -30], [108, -28], [106, -56], [102, -80], [86, -96]]), HAIR, { id: 3624, lead: 4, matW: 5, light: lp, paint: g => {
    for (let i = 0; i < 4; i++) brush(g, [[96 + i * 5, -106], [108 + i * 3, -80], [112 + i * 2, -40]], 1.6, { color: 'rgba(20,10,4,.6)' }); } });
  P.piece(smooth([[78, -56], [112, -56], [124, -10], [128, 52, 1], [70, 52, 1], [72, -10]]), COL.green2, { id: 3621, lead: 5, matW: 9, light: lp, paint: g => { brush(g, [[96, -40], [92, 0], [96, 46]], 2.4); brush(g, [[82, -50], [96, -44], [110, -50]], 2.2); } });
  P.piece(smooth([[70, 30], [40, 34], [36, 96, 1], [52, 96, 1], [58, 50]]), COL.olive, { id: 3622, lead: 4.5, matW: 6, light: lp });   // legs toward the fire
  P.piece(smooth([[84, -66, 1], [96, -66, 1], [98, -52, 1], [84, -52, 1]]), FLESH, { id: 3628, lead: 3, mat: false, light: lp });       // neck
  P.piece(ellipse(88, -84, 19, 23), FLESH, { id: 3623, lead: 4, matW: 4, light: lp, paint: g => face(g, 84, -82, 20, -1, 'play') });
  P.piece(smooth([[70, -98], [80, -108], [96, -106], [92, -98], [80, -96]]), HAIR, { id: 3629, lead: 3.5, mat: false, light: lp });      // fringe
  // his guitar across the lap, the neck rising toward the fire (mirrored, so the strings face us)
  P.save(); P.translate(100, 8); P.rotate(.5); P.scale(-.36, .36);
  P.piece(smooth([[-120, 0], [-104, -34], [-70, -42], [-44, -26], [-20, -30], [8, -44], [40, -34], [50, 0], [40, 34], [8, 44], [-20, 30], [-44, 26], [-70, 42], [-104, 34]]), '#c28636', { id: 3625, lead: 7, matW: 14, light: lp, paint: g => {
    g.fillStyle = 'rgba(30,16,6,.92)'; g.beginPath(); g.arc(-18, 0, 14, 0, 7); g.fill(); brush(g, [[-86, -16], [-86, 16]], 6, { w0: .7, w1: .7 });
    g.strokeStyle = g.__col; g.lineWidth = 4; g.beginPath(); g.moveTo(-100, -22); g.quadraticCurveTo(-80, -36, -56, -30); g.stroke(); } });
  P.piece(smooth([[44, -8, 1], [210, -6, 1], [210, 6, 1], [44, 8, 1]]), COL.brown, { id: 3626, lead: 6, mat: false, light: lp, paint: g => { g.strokeStyle = 'rgba(30,16,6,.7)'; g.lineWidth = 2; for (let f = 70; f < 210; f += 24) { g.beginPath(); g.moveTo(f, -7); g.lineTo(f, 7); g.stroke(); } } });
  P.piece(smooth([[208, -11, 1], [250, -15, 1], [254, 15, 1], [208, 11, 1]]), '#6b4520', { id: 3636, lead: 5, mat: false, light: lp });
  P.restore();
  // arms: the fretting hand on the neck, the strumming hand over the sound hole, stepping on the beat (8 fps)
  P.piece(capsule(82, -46, 56, -20, 8, 7), COL.green, { id: 3637, lead: 4.5, mat: false, light: lp });
  P.piece(circle(53, -19, 6.5), FLESH, { id: 3638, lead: 3, mat: false, light: lp });
  const ha = lerp(-.1, .45, strum), hx = 104 + Math.sin(ha) * 14, hy = 10 - Math.cos(ha) * 4;
  P.piece(capsule(108, -44, hx, hy, 9, 7), COL.green, { id: 3627, lead: 4.5, mat: false, light: lp });
  P.piece(circle(hx - 2, hy + 3, 7), FLESH, { id: 3639, lead: 3, mat: false, light: lp });
  // the writer, seated nearer to us on the right, paper on his knee and a pen (fair long hair, murrey tunic), looking down at the page
  P.piece(smooth([[150, -84], [162, -98], [184, -98], [198, -82], [204, -50], [206, -16], [192, -16], [188, -44], [184, -66], [164, -76]]), HAIR2, { id: 3632, lead: 4, matW: 5, light: lp, paint: g => {
    for (let i = 0; i < 4; i++) brush(g, [[174 + i * 5, -94], [186 + i * 3, -66], [192 + i * 3, -24]], 1.6, { color: 'rgba(60,32,8,.55)' }); } });
  P.piece(smooth([[150, -40], [186, -42], [198, 20], [204, 64, 1], [138, 64, 1], [142, 10]]), COL.purple, { id: 3630, lead: 5, matW: 9, light: lp, paint: g => brush(g, [[160, -36], [172, -30], [184, -36]], 2.2) });
  P.piece(smooth([[160, -50, 1], [172, -50, 1], [174, -36, 1], [160, -36, 1]]), FLESH, { id: 3640, lead: 3, mat: false, light: lp });
  P.piece(ellipse(166, -68, 19, 23), FLESH, { id: 3631, lead: 4, matW: 4, light: lp, paint: g => face(g, 162, -66, 20, -1, 'write') });
  P.piece(smooth([[150, -82], [160, -92], [176, -90], [170, -82], [158, -80]]), HAIR2, { id: 3641, lead: 3.5, mat: false, light: lp });   // fringe
  P.piece(smooth([[112, 8, 1], [166, 0, 1], [170, 32, 1], [116, 40, 1]]), '#efe9d2', { id: 3633, lead: 4, mat: false, light: L('paper') || lp, paint: g => {   // the paper: scribble lines appear one per beat (never letters)
    g.strokeStyle = 'rgba(44,26,12,.85)'; g.lineWidth = 2; const n = st.lines ?? 0;
    for (let i = 0; i < Math.min(5, Math.ceil(n)); i++) { const yy = 10 + i * 5.6, w = 40 * clamp(n - i); g.beginPath(); for (let k = 0; k <= 10; k++) { const xx = 120 + k / 10 * w; g.lineTo(xx, yy + Math.sin(k * 2.1 + i) * 1.5); } g.stroke(); }
  } });
  P.piece(capsule(178, -30, 150, 14, 8, 6), COL.purple, { id: 3634, lead: 4, mat: false, light: lp });
  P.piece(circle(148, 14, 6.5), FLESH, { id: 3642, lead: 3, mat: false, light: lp });
  P.piece(capsule(144, 10, 160, -18, 1.9, 1.7), '#2a1a10', { id: 3635, lead: 2, mat: false });   // the pen
  P.restore();
}
