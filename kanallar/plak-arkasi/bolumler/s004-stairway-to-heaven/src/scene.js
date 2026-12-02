// scene.js · one state → one frame. The camera is an affine view of the wall plane: cam = [x, y, zoom] is the world point at the
// screen centre (540, 960). The glass (G), the stone/lead/iron (S), the light map (L), the dust (R) and the overlay (O) are 2D
// canvases; comp.js lights and composites them.
import { mulberry, hash, clamp } from './lib.js';
import { LMK } from './comp.js';
import { LPass, drawStone, drawLancet, HW, BOT, APEX, TITLE, STEPS } from './window.js';
import * as ST from './stations.js';

export const W = 1080, H = 1920;
export const camMatrix = (cam) => new DOMMatrix().translate(W / 2, H / 2).scale(cam[2]).translate(-cam[0], -cam[1]);
export const toScreen = (cam, x, y) => [W / 2 + (x - cam[0]) * cam[2], H / 2 + (y - cam[1]) * cam[2]];
export const rgbL = (c) => c ? `rgb(${[0, 1, 2].map(i => Math.round(255 * clamp(c[i] / LMK))).join(',')})` : null;   // backlight units → light-map colour

// station placement (world): the lady at the foot (left), instruments under the first flight (right), the record (right triangle),
// the other road (left), the drum (right, halfway up), the hearth (left, below the top landing)
export const PLACE = {
  lady: [-196, 2800, 330], instruments: [118, 2732, .78], record: [196, 2096, .78], drum: [178, 1418, .78], hearth: [-169, 1150, .78],
};

export function renderScene(C, CV, comp, st) {
  const { G, S, L, R, O } = C;
  for (const c of [G, S, L, R, O]) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, W, H); c.filter = 'none'; }
  L.fillStyle = '#000'; L.fillRect(0, 0, W, H); L.globalCompositeOperation = 'lighter';
  const cam = st.cam, M = camMatrix(cam), hw = W / 2 / cam[2], hh = H / 2 / cam[2], view = [cam[0] - hw, cam[1] - hh, cam[0] + hw, cam[1] + hh];
  drawStone(S, M, view, { title: st.title, gild: st.gild ?? 1 });
  const P = new LPass(G, S, L); P.setTransform(M);
  const lit = st.lit || {}, part = (k) => rgbL(lit[k]);
  const lightOf = (key, arg) => {
    if (key === 'step') return rgbL(st.stepLight ? st.stepLight(arg) : null);
    if (key === 'q') return rgbL(st.quarryLight ? st.quarryLight(arg) : null);
    if (key === 'ray') return rgbL(st.rayLight ? st.rayLight(arg) : lit.head);
    if (key === 'door') return rgbL(lit.door || lit.head);
    return part(key);
  };
  drawLancet(P, view, lightOf, (P) => {
    const near = (p, r) => p[0] > view[0] - r && p[0] < view[2] + r && p[1] > view[1] - r && p[1] < view[3] + r;
    const s = st.stations || {};
    if (near(PLACE.instruments, 300)) ST.instruments(P, PLACE.instruments[0], PLACE.instruments[1], PLACE.instruments[2], part);
    if (near(PLACE.record, 300)) ST.record(P, PLACE.record[0], PLACE.record[1], PLACE.record[2], s.record, part);
    if (near([-180, 1800], 400)) ST.otherRoad(P, s.road, part);
    if (near(PLACE.drum, 300)) ST.drum(P, PLACE.drum[0], PLACE.drum[1], PLACE.drum[2], s.drum, part);
    if (near(PLACE.hearth, 300)) ST.hearth(P, PLACE.hearth[0], PLACE.hearth[1], PLACE.hearth[2], s.hearth, part);
    for (const [cx, cy, u] of s.coins || []) if (near([cx, cy], 200)) ST.coin(P, cx, cy - (1 - u) * 30, part);   // the coins she laid on the steps (s3a)
    const ld = s.lady || {}, lp = ld.pos || [PLACE.lady[0], PLACE.lady[1]];
    if (near(lp, 400)) ST.lady(P, lp[0], lp[1], PLACE.lady[2], ld, part);
  });
  // dust in the air in front of the lit glass (the shafts come toward us; only motes are drawn)
  if ((st.dust ?? 0) > 0) {
    R.globalCompositeOperation = 'lighter'; const rnd = mulberry(77), tt = st.time || 0;
    for (let k = 0; k < 160; k++) {
      const u = rnd(), v = rnd(), sp = .5 + rnd(), x = 80 + u * 920 + Math.sin(tt * .5 + k) * 14, y = ((v * 1300 + 300 + tt * 9 * sp) % 1300) + 200;
      const a = st.dust * (.5 + .5 * Math.sin(tt * 2.1 + k * 3.1)) * .22, r = .9 + rnd() * 1.8;
      R.fillStyle = `rgba(${Math.round(255 * a)},${Math.round(232 * a)},${Math.round(196 * a)},1)`; R.beginPath(); R.arc(x, y, r, 0, 7); R.fill();
    }
    R.globalCompositeOperation = 'source-over';
  }
  if (st.overlay) st.overlay(O);
  const tl = (x, y) => toScreen(cam, x, y);
  comp.render(CV, {
    cam, skyI: st.skyI ?? .12, skyCol: st.skyCol, amb: st.amb ?? .16, ambCol: st.ambCol, haze: st.haze ?? .5,
    win: [-HW, APEX, HW, BOT], winI: st.winI ?? .3, winCol: st.winCol, pts: st.pts || [], sweep: st.sweep, sweepH: st.sweepH,
    expo: st.expo ?? 1.1, bloom: st.bloom ?? .55, thr: st.thr ?? .5, vign: st.vign ?? .4, sat: st.sat ?? 1.1, contrast: st.contrast ?? .12,
    fade: st.fade || 0, grey: st.grey || 0, tint: st.tint, time: st.time || 0,
  });
}
