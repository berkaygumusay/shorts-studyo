// cover.js · publish/cover.jpg of "Hotel California" (index.html?cover=1). Not part of the film: main.js enters here only with ?cover=1.
// The same print as the film's opening poster (hotel.js, silk.js), without the narration block and the künye: the world simply goes on
// below the hotel (the ground bands, the road and its dashes to the paper border) and the title is printed 10 % larger.
// The road is bare paper at the door and goes down into the night toward the viewer in far-ink lines that thicken and close (no wide bright cone at the foot, G4).
import { makeTL } from './timeline.js';
import { makeTextures, paperSheet, ink, inkFinish, polyPath, rectPath, mulberry, hash, clamp } from './silk.js';
import { W, H, PAPER, PAL, ART, VP, DOOR, INK_REG, buildHotel, drawHotel, measureType, setFont } from './hotel.js';

const K = 1.10;                                                  // the title's scale against the film's poster (hotel.js TYPE, TXT_W 800)
const CAM = { fx: 540, fy: 1400, cx: 540, cy: 1474, s: 1 };      // the hotel a little larger than in the film (.94) and lower: its base on y 1474
const TITLE_Y = 412;                                             // HOTEL's baseline
const DASH = .6;                                                 // the road dashes' phase: the last dash ends inside the 3:4 band, none is cut by the foot of the sheet
const R2 = (seed, amp) => [(hash(seed * 3.1 + 1) - .5) * 2 * amp, (hash(seed * 7.7 + 1.3) - .5) * 2 * amp];   // as hotel.js
const pulse = (p) => { const f = p - Math.floor(p); return f < .12 ? f / .12 : Math.pow(1 - (f - .12) / .88, 2.4); };   // as film.js

// the poster's stars (buildHotel: same seed and count), the larger title's area kept clean
function coverStars() {
  const r = mulberry(31), stars = new Path2D(), y1 = 720;
  for (let k = 0; k < 120; k++) {
    const x = ART[0] + 10 + r() * (ART[2] - 20), y = ART[1] + 10 + Math.pow(r(), 1.3) * 880, s = r() < .9 ? 1.2 + r() * 1.3 : 2.6 + r() * 1.2;
    if (y > 260 && y < y1 && x > 70 && x < 1010) continue;
    stars.moveTo(x + s, y); stars.arc(x, y, s, 0, Math.PI * 2); stars.closePath();
  }
  const x = 152, y = 742, a = 15, b = 3.4;                       // the one large star, under the title
  stars.addPath(polyPath([[x, y - a], [x + b, y - b], [x + a, y], [x + b, y + b], [x, y + a], [x - b, y + b], [x - a, y], [x - b, y - b]]));
  return stars;
}

export function startCover(canvas, data) {
  const ctx = canvas.getContext('2d'), TL = makeTL(data.timeline), p = TL.pos(.1);
  const T = makeTextures(PAPER, 11), S = buildHotel(), M = measureType(ctx);
  S.starsPoster = coverStars();
  const X = Object.fromEntries(data.texts.texts.map(q => [q.id, q.text]));

  // road geometry of hotel.js (world)
  const KZ = DOOR.base - VP[1], roadX = (y) => 86 * (y - VP[1]) / KZ;
  const toWorld = (y) => CAM.fy + (y - CAM.cy) / CAM.s, toScr = (y) => CAM.cy + (y - CAM.fy) * CAM.s;

  function road() {
    // from y 1640 the night comes up the road: thin far-ink lines that thicken and close by y ≈ 1770, flat far ink below them
    const Y0 = 1640, Y1 = ART[1] + ART[3], y0 = toWorld(Y0), y1 = toWorld(Y1) + 4, cone = polyPath([[VP[0] - roadX(y0), y0], [VP[0] + roadX(y0), y0], [VP[0] + roadX(y1), y1], [VP[0] - roadX(y1), y1]]);
    const TH = [3, 5, 8, 12, 17, 23], GAP = 12, bands = new Path2D(); let y = y0;
    for (const th of TH) { bands.rect(VP[0] - 900, y, 1800, th); y += th + GAP; }
    bands.rect(VP[0] - 900, y, 1800, y1 - y);
    ctx.save(); ctx.setTransform(CAM.s, 0, 0, CAM.s, CAM.cx - CAM.fx * CAM.s, CAM.cy - CAM.fy * CAM.s); ctx.clip(cone);
    ink(ctx, { path: bands }, { color: PAL.far, reg: INK_REG.far, sheen: 1, trap: 1, lw: 1.8 });
    ctx.restore();
    // the last centre dash over those lines (the same dash the print laid at this phase: y 1592–1674); the next one would start past the foot of the sheet
    const dashes = new Path2D();
    for (let k = -1; k < 40; k++) {
      const za = 5.5 - .3 * (k + DASH), zb = Math.max(.012, za - .13); if (za <= .02) break; if (za > 5.3) continue;
      const a = VP[1] + KZ / za, b = VP[1] + KZ / zb; if (b < y0) continue;
      const w0 = roadX(a) * .04, w1 = roadX(b) * .04;
      dashes.addPath(polyPath([[VP[0] - w0, a], [VP[0] + w0, a], [VP[0] + w1, b], [VP[0] - w1, b]]));
    }
    ctx.save(); ctx.beginPath(); ctx.rect(...ART); ctx.clip(); ctx.setTransform(CAM.s, 0, 0, CAM.s, CAM.cx - CAM.fx * CAM.s, CAM.cy - CAM.fy * CAM.s);
    ink(ctx, { path: dashes }, { color: PAL.near, reg: INK_REG.near, sheen: 1, trap: 1, lw: 1.8 });
    ctx.restore();
  }

  function title() {
    const cx = 540, hS = 100 * K, hTr = 34 * K, cS = M.calSize * K, cTr = M.calTrack * K, cW = 800 * K, aS = 40 * K, aTr = 9 * K;
    const yH = TITLE_Y, yC = Math.round(yH + 26 * K + M.calCap * K), yA = yC + Math.round(66 * K);
    const put = (seed, color, fn) => ink(ctx, { paint: fn }, { color, reg: R2(seed, 1.4) });
    put(51, PAL.peach, (c) => { setFont(c, 800, hS, 'expanded'); c.letterSpacing = hTr + 'px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(X.hotel, cx - (M.hotelW * K) / 2, yH); });
    put(52, PAL.peach, (c) => { setFont(c, 900, cS, 'extra-condensed'); c.letterSpacing = cTr + 'px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(X.california, cx - cW / 2, yC); });
    put(53, PAPER, (c) => { setFont(c, 700, aS, 'semi-expanded'); c.letterSpacing = aTr + 'px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(X.artist.replace(/ · /, '  ·  '), cx - (M.artistW * K) / 2, yA); });
    const yy = yA - 17 * K, x0 = cx - (M.artistW * K) / 2 - 28 * K, x1 = cx + (M.artistW * K) / 2 + 28 * K, r = new Path2D();
    r.rect(cx - cW / 2, yy, x0 - (cx - cW / 2), 6 * K); r.rect(x1, yy, cx + cW / 2 - x1, 6 * K);
    ink(ctx, { path: r }, { color: PAL.rose, reg: INK_REG.rose, sheen: 1, lw: 1.2 });
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    paperSheet(ctx, T, 0, 0, W, H, .6);
    ctx.save(); ctx.beginPath(); ctx.rect(...ART); ctx.clip();
    drawHotel(ctx, T, S, { cam: CAM, stars: 'poster', who: 'sun', sunK: clamp(pulse(p)), dash: DASH, plaque: { text: X.sign0, color: PAL.peach } });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    road();
    title();
    ctx.restore();
    inkFinish(ctx, T, 0, 0, W, H, .6, 1);
  }
  window.DUR = 1; window.EV = []; window.TEXTS = () => [];
  window.render = render;
  render();
  window.READY = true;
}
