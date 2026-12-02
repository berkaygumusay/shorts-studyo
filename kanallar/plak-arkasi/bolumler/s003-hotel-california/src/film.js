// film.js · "Hotel California" (Şarkıların Hikâyeleri No. 001): schedule, cameras, captions, TEXTS, EV.
// Every time below is read from timeline.json as (bar, beat) through TL.at — no seconds are written in this file.
// Every on-screen string comes from script/narration.json or script/texts.json.
// v8: 18 bars; one sentence at a time in the fixed block at the foot (G13); every sentence has its own picture and every bar an event (G14);
// the film ends by going down to the dark ink (no loop).
import { makeTL, filmEnd } from './timeline.js';
import { makeTextures, paperSheet, ink, wipeRegion, wipeFront, squeegee, inkFinish, rectPath, clamp, lerp, hash } from './silk.js';
import { W, H, PAPER, PAL, ART, VP, PLAQUE, CANDLE, INK_REG, buildHotel, drawHotel, measureType, typeBoxes, toScreen, setFont, paperFill, inverse, contrast } from './hotel.js';
import { drawCorridor, drawRunner, drawParty } from './interior.js';
import { LOGO, drawEndLogo, logoBoxes } from './endlogo.js';

export function makeFilm(canvas, data, opts = {}) {
  const ctx = canvas.getContext('2d');
  const TL = makeTL(data.timeline), at = TL.at, pos = TL.pos, posAt = TL.posAt, END = TL.dur;
  const DUR = filmEnd(TL, data.narration.fade);   // 2026-11-18: the film's length = END + fade.tail_beats (the logo holds ~2 s); the fade keys stay on END
  const half = (bar, beat) => [at(bar, beat), at(bar, beat + .5)];       // a half-beat move starting on (bar, beat)
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const eo = x => 1 - Math.pow(1 - x, 3), eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const pulse = (p) => { const f = p - Math.floor(p); return f < .12 ? f / .12 : Math.pow(1 - (f - .12) / .88, 2.4); };   // a hit on the beat, ±0.1 s tolerant
  const stepper = (x, w = .55) => { const k = Math.floor(x), f = x - k; return k + eo(Math.min(1, f / w)); };            // one step per unit, with settle
  const X = Object.fromEntries(data.texts.texts.map(q => [q.id, q])), tx = id => X[id].text;
  const span = id => [X[id].from ? at(...X[id].from) : -1, at(...X[id].to)];

  const T = makeTextures(PAPER, 11), S = buildHotel(), M = measureType(ctx), TB = typeBoxes(M);
  const typeTexts = { hotel: tx('hotel'), california: tx('california'), artist: tx('artist') };
  const SIGN = { text: tx('sign0'), color: PAL.peach };

  // ---------------- schedule: one picture per sentence (G14). Every time from (bar, beat) ----------------
  const NL = Object.fromEntries(data.narration.lines.map(n => [n.id, n])), S0 = id => at(NL[id].bar, NL[id].beat);
  const B = {
    door: S0('s1b'), road: S0('s2a'), bell: S0('s2b'), walk: S0('s3a'), stop: S0('s3b'), room: S0('s4a'), hall: S0('s4b'), night: S0('s5a'), exit: S0('s5b'), push: S0('s6a'),
    title: span('hotel')[1],                                     // the title is read until here (cover framing), then the camera moves
    drift: [at(1, 1), at(2, 1)], dive: [at(2, 1), at(4, 1)],     // P1–P2: a slow drift down, then one push into the door
    slip: at(1, 2.5), slip2: at(2, 1), sunSink: [at(3, 1), at(3, 3)], dark: at(3, 3),
    roadArrive: [at(4, 1), at(5, 3)], windows: at(5, 1),
    bellIn: half(5, 3), plaque: [span('plaque2')[0], at(1, 1 + pos(span('plaque2')[0]) + .5)], bellStep: half(6, 1), bellStep2: half(7, 1),
    shimmer: at(8, 1), farFlare: [at(8, 3), at(9, 1)],
    womanIn: half(9, 2), flare: [at(9, 3), at(10, 1)], halt: at(9, 3),
    refl: half(10, 3), pour: [half(10, 4), half(11, 2), half(11, 3.5)],
    hallFlare: [at(12, 3), at(13, 1)],
    allLit: at(14, 1), tilt: [at(14, 3), at(15, 1)], nightFlare: [at(15, 1), at(15, 1.5)],
    arrive: [S0('s5b'), at(16, 1)], darkPrint: half(16, 1), back: half(16, 3), fwd: half(17, 1),
    fade: [at(...data.narration.fade.from), at(...data.narration.fade.to)],
  };
  B.end = B.fade[0];
  B.logo = [B.fade[1], at(1, 1 + pos(B.fade[1]) + LOGO.inBeats)];   // the series logo on the dark ink (G5 logo space): from fade.to, in over half a beat
  if (!(B.fade[1] > B.fade[0] && B.fade[1] <= END + 1e-6)) throw new Error('narration.json fade: to must be after from and inside the film');
  const sweep = (dir, beads) => ({ dir, beads });
  const MID = [{ t0: 0, t1: 1, color: PAL.mid }];
  const SCENES = [
    { id: 'poster', t0: -1 },                                                            // P1 s1a (cover) → P2 s1b: one push into the door
    // blade: false on every full-page pull (2026-11-17, batch re-render v2): the full-height / full-width squeegee read on a frame as a
    // stray thin line across the picture and the block (first seen at 8.21 s, review/blok_v2/before_after.jpg, during the door push;
    // the same on stop 26.1, hall 35.5, run 46.3 and the down/up pulls). The ragged ink front of each pull stays; only the blade is gone.
    { id: 'doorDark', t0: B.dark, sweep: sweep('right', [{ t0: 0, t1: .5, color: PAL.far }, { t0: .5, t1: 1, color: PAL.mid }]), blade: false },   // P2: the arches are re-inked dark
    { id: 'road', t0: B.road, sweep: sweep('down', MID), blade: false },                               // P3 s2a
    { id: 'bell', t0: B.bell },                                                          // P4 s2b (camera move)
    { id: 'walk', t0: B.walk, sweep: sweep('down', MID), blade: false },                               // P5 s3a
    { id: 'stop', t0: B.stop, sweep: sweep('left', [{ t0: 0, t1: 1, color: PAL.far }]), blade: false }, // P6 s3b
    { id: 'room', t0: B.room, sweep: sweep('up', MID), blade: false },                                 // P7 s4a
    { id: 'hall', t0: B.hall, sweep: sweep('right', [{ t0: 0, t1: .34, color: PAL.rose }, { t0: .34, t1: .68, color: PAL.peach }, { t0: .68, t1: 1, color: PAL.sun }]), blade: false },   // P8 s4b
    { id: 'night', t0: B.night, sweep: sweep('down', MID), blade: false },                             // P9 s5a
    { id: 'run', t0: B.exit, sweep: sweep('left', [{ t0: 0, t1: .5, color: PAL.far }, { t0: .5, t1: 1, color: PAL.rose }]), blade: false },   // P10 s5b, P11 s6a (the push)
  ];
  for (const sc of SCENES) if (sc.sweep) sc.t1 = at(1, 1 + pos(sc.t0) + .5);

  // ---------------- layout: the picture lives above the narration block, open to the paper border (the künye is inside the block) ----------------
  const BLOCK = [40, 1400, 1000, 280], BLOCK_TOP = BLOCK[1];   // 2026-11-17: y 1400–1680 (Instagram preview; was 1236–1516)

  // ---------------- cameras ----------------
  // the poster camera (2026-11-17, block at y 1400): the hotel nearly at the intro poster's own size (.94), its base (world y 1400) on
  // y 1352 so a strip of the road and the first ground step show above the block; the title stays in screen space (HOTEL from y 335)
  const CAM0 = { fx: 540, fy: 1400, cx: 540, cy: 1352, s: .94 };
  const PV = toScreen(CAM0, VP[0], VP[1]);
  // P1 → P2: a screen-space view over the whole poster. 1.1 → 2.1 a slow drift down (the title stays readable, inside the safe area);
  // 2.1 → 4.1 one eased push into the door (about the sun), the title leaves the frame
  const DIVE_C = [540, 1236], DIVE_K = 2.25, TYPE_CLIP = [...ART];   // the title is clipped only by the paper border as the push carries it up
  function posterView(t) {
    const d = 34 * seg(t, ...B.drift), k = Math.exp(Math.log(DIVE_K) * eio(seg(t, ...B.dive)));
    return { k, x: DIVE_C[0] * (1 - k), y: DIVE_C[1] * (1 - k) + d };
  }
  const camFar = (s) => ({ fx: 540, fy: 1272, cx: 540, cy: 980, s });   // the horizon on y 980: sky above, the road down to the block
  const CAM_BELL = { fx: 540, fy: 806, cx: 540, cy: 790, s: 2.6 };
  const CAM_DOOR = { fx: 540, fy: 833, cx: 540, cy: 400, s: 1.5 };     // the door base (world 1400) on y 1250, the gable top on ~218
  const mixCam = (a, b, e) => ({ fx: lerp(a.fx, b.fx, e), fy: lerp(a.fy, b.fy, e), cx: lerp(a.cx, b.cx, e), cy: lerp(a.cy, b.cy, e), s: Math.exp(lerp(Math.log(a.s), Math.log(b.s), e)) });
  const FAR0 = .15, FARK = 1.36, farS = (x) => FAR0 * Math.pow(FARK, stepper(x));
  const ROAD_STEPS = 6;
  function camRoad(t) {                                        // P3: one step nearer on every beat; P4: up to the bell, two steps in
    if (t < B.bell) return camFar(farS(Math.min(ROAD_STEPS, pos(t) - pos(B.road))));
    const a = camFar(FAR0 * Math.pow(FARK, ROAD_STEPS)), c = mixCam(a, CAM_BELL, eo(seg(t, ...B.bellIn)));
    c.s *= (1 + .04 * eo(seg(t, ...B.bellStep))) * (1 + .04 * eo(seg(t, ...B.bellStep2))) * (1 + .03 * seg(t, B.bellIn[1], B.walk));   // the board stays inside x 60–940
    return c;
  }
  const camWalk = (t) => ({ fx: 540, fy: 1272, cx: 540, cy: 800, s: .2 * Math.exp(Math.log(1.7) * seg(t, B.walk, B.stop)) });   // P5: a steady approach behind the walker (horizon on y 800: the far light higher, a long road under him)
  const camStop = (t) => { const c = { ...CAM_DOOR }; c.s *= 1 + .06 * seg(t, B.stop, B.room); return c; };
  // P9: the hotel at night, a slow lateral dolly; on 14.3 the camera tilts up to the bell gable
  const camNight = (t) => { const x = seg(t, B.night, B.exit), up = eio(seg(t, ...B.tilt)); return { fx: lerp(430, 650, x), fy: lerp(1080, 940, up), cx: 540, cy: lerp(930, 800, up), s: 1.26 * (1 + .1 * x) }; };
  const plaqueAt = (t) => t < B.plaque[0] ? {} : { text: tx('plaque2'), color: PAL.peach, p: seg(t, ...B.plaque) };

  // ---------------- scenes ----------------
  const ZH = [540, 830];                                          // the corridor's vanishing point (and the print's centre of scale)
  const K0 = 7.2, K1 = 2.6, K2 = 2.34, KIN = .78;                // the print at the corridor's end = the sheet ÷ K: far · reached · after standing · past the sheet (into its door)
  let POSTER = null, POSTER_HI = null, POSTER_DK = null, POSTER_DK_HI = null;
  const posterRect = (K) => [ZH[0] - ZH[0] / K, ZH[1] - ZH[1] / K, W / K, H / K];
  const RUN_Y = 1290, RUN_H = 330, D0 = (RUN_Y - posterRect(K2)[1]) * K2 - PV[1];
  const pushX = (t) => { const x = seg(t, B.push, B.end); return lerp(x, eio(x), .5); };
  function endK(t) {                                              // never nearer (the run) → reached (16.1) → a creep → the push makes it the sheet (fade start) → on into its door
    if (t < B.arrive[1]) return Math.exp(lerp(Math.log(K0), Math.log(K1), eio(seg(t, ...B.arrive))));
    if (t < B.push) return Math.exp(lerp(Math.log(K1), Math.log(K2), seg(t, B.arrive[1], B.push)));
    if (t < B.end) return Math.exp(lerp(Math.log(K2), 0, pushX(t)));
    return Math.exp(lerp(0, Math.log(KIN), seg(t, B.end, B.fade[1])));
  }
  // the print at the corridor's end: the opening poster, and from 16.1 its dark face (pulled across it in half a beat)
  function endPrint(t, r) {
    const hi = pulse(pos(t)) > .45, dk = seg(t, ...B.darkPrint);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingQuality = 'high';
    if (dk < 1) ctx.drawImage(hi ? POSTER_HI : POSTER, r[0], r[1], r[2], r[3]);
    if (dk > 0) { const box = [r[0], r[1], r[2], r[3]]; ctx.save(); if (dk < 1) ctx.clip(wipeRegion(box, 'right', dk, 83, 30 * r[2] / W, 5)); ctx.drawImage(hi ? POSTER_DK_HI : POSTER_DK, r[0], r[1], r[2], r[3]); ctx.restore();
      if (dk < 1) { const x = wipeFront(box, 'right', dk, 30 * r[2] / W); squeegee(ctx, [x + 4, r[1] - 10], [x + 4, r[1] + r[3] + 10], [1, 0], { color: PAL.mid, roll: x / 20, handle: .4, scale: .8, bead: 12, seed: 8 }); } }
    ctx.restore();
  }
  // the walk into the print: he does not get out — he walks up its road to the hotel door
  function walker(t) {
    const x = seg(t, B.push, B.end); if (x >= .985) return;
    const K = endK(t), r = posterRect(K), d = D0 * Math.pow(30 * CAM0.s / D0, Math.pow(x, 1.15)), h = RUN_H * K2 * d / D0 / K;
    const q = Math.floor(pos(t) - pos(B.push)), f = pos(t) - pos(B.push) - q;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], BLOCK_TOP - ART[1]); ctx.clip();
    drawRunner(ctx, PV[0], r[1] + (PV[1] + d) / K, h, 3 + q % 2, Math.sin(Math.PI * f)); ctx.restore();
  }
  const litAt = (t) => { const p = pos(t), q = Math.floor(2 * p); return [0, 1, 2, 3, 4, 5, 6, 7].map(i => hash(i * 1.7 + q * .31) > .45); };

  const draw = {
    poster(t) {                                                   // P1 (and P2 until 3.3): the cover, a drift, then the push into the door
      const p = pos(t), V = posterView(t);
      const x = p - pos(B.slip), x2 = p - pos(B.slip2), j2 = x2 > 0 ? Math.exp(-x2 * 2.2) * Math.min(1, x2 / .12) : 0;
      const a = x > 0 ? (6 + 12 * Math.exp(-x * 2.2)) * Math.min(1, x / .12) + 13 * j2 : 0;
      drawHotel(ctx, T, S, { cam: CAM0, view: V, stars: 'poster', who: 'sun', sunK: pulse(p) + 1.6 * j2, sunDrop: eio(seg(t, ...B.sunSink)), dash: p, plaque: SIGN, typeClip: TYPE_CLIP, type: { M, p: [1, 1, 1], texts: typeTexts, slip: [a * .82, a * .57] } });
    },
    doorDark(t) {                                                 // P2 from 3.3: the same door, the sun gone, the arches re-inked night blue
      drawHotel(ctx, T, S, { cam: CAM0, view: posterView(t), stars: 'poster', who: 'none', dash: pos(t), plaque: SIGN, ringInk: { peach: 'far', rose: 'mid', near: 'near' }, lit: [0, 0, 0, 0, 0, 0, 0, 0], typeClip: TYPE_CLIP, type: { M, p: [1, 1, 1], texts: typeTexts } });
    },
    road(t) {                                                     // P3: the far light, one step nearer each beat; from 5.1 the rooms light up one by one
      const p = pos(t), cam = camRoad(t), w = t < B.windows ? -1 : Math.floor(2 * (p - pos(B.windows)));
      drawHotel(ctx, T, S, { cam, stars: 'open', who: 'sun', sunK: pulse(p), dash: p, lit: [0, 1, 2, 3, 4, 5, 6, 7].map(i => [1, 5, 0, 6, 3, 7, 2, 4].indexOf(i) <= w) });
      shimmer(t, cam, p, cam.s < .3);
    },
    bell(t) {                                                     // P4: the bell rings on every beat; the name board is printed
      const p = pos(t), cam = camRoad(t), xb = p - pos(B.bell), fb = xb - Math.floor(xb), ringing = t >= B.bellIn[1];
      drawHotel(ctx, T, S, { cam, stars: 'open', who: 'sun', sunK: pulse(p), dash: p, lit: [1, 1, 1, 1, 1, 1, 1, 1], bell: .34 * Math.cos(Math.PI * xb), ringsN: ringing ? (fb < .1 ? 1 : fb < .22 ? 2 : fb < .7 ? 3 : 0) : 0, plaque: plaqueAt(t) });
    },
    walk(t) {                                                     // P5: the tired traveller walks up the night road toward the one far light
      const p = pos(t), cam = camWalk(t), x = seg(t, B.walk, B.stop);
      drawHotel(ctx, T, S, { cam, stars: 'open', who: 'sun', sunK: pulse(p) + 2 * seg(t, ...B.farFlare) * (1 - seg(t, ...B.farFlare)) * 2, dash: p * 1.5 });
      shimmer(t, cam, p, t >= B.shimmer);
      const q = Math.floor(p - pos(B.walk)), f = p - pos(B.walk) - q;
      clipArt(() => drawRunner(ctx, lerp(446, 488, x), lerp(1372, 1300, x), lerp(330, 262, x), 3 + q % 2, Math.sin(Math.PI * f)));
    },
    stop(t) {                                                     // P6: the woman in the lit door, a candle; the traveller walks in and stops
      const p = pos(t), cam = camStop(t);
      drawHotel(ctx, T, S, { cam, stars: 'open', who: 'woman', womanP: seg(t, ...B.womanIn), sunK: pulse(p), dash: p, flame: Math.floor(p * 2), plaque: { text: tx('plaque3'), color: PAL.peach }, lit: [1, 1, 0, 1, 1, 0, 1, 1] });
      flareRings(t, cam, p);
      const walking = t < B.halt, q = Math.floor(p - pos(B.stop)), f = p - pos(B.stop) - q, x = seg(t, B.stop, B.halt);
      clipArt(() => drawRunner(ctx, lerp(150, 286, eo(x)), 1384, 420, walking ? 3 + q % 2 : 2, walking ? Math.sin(Math.PI * f) : .15 * pulse(p)));
    },
    room(t) {                                                     // P7: the table and the ceiling mirror; a slow push
      const p = pos(t), k = 1 + .07 * seg(t, B.room, B.hall), fill = .28 * B.pour.reduce((a, q) => a + eo(seg(t, ...q)), 0);
      drawParty(ctx, T, { refl: seg(t, ...B.refl), fill, bub: (p - pos(B.room)), view: { k, x: 540 * (1 - k), y: 900 * (1 - k) } });
    },
    hall(t) { corridor(t, true); },
    night(t) {                                                    // P9: the hotel's night lights from outside — rooms blink on the half-beat, 14.1 all lit, a dolly and a tilt
      const p = pos(t), cam = camNight(t), all = t >= B.allLit && t < B.tilt[0];
      drawHotel(ctx, T, S, { cam, stars: 'open', who: 'sun', sunK: pulse(p) + 2.4 * (1 - seg(t, ...B.nightFlare)) * (t >= B.nightFlare[0] ? 1 : 0), dash: p, lit: all ? [1, 1, 1, 1, 1, 1, 1, 1] : litAt(t), plaque: SIGN });
    },
    run(t) { corridor(t, false); },
  };
  function clipArt(fn) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], BLOCK_TOP - ART[1]); ctx.clip(); fn(); ctx.restore(); }
  function shimmer(t, cam, p, on) {                               // paper rings around the far light, twinkling on the half-beat
    if (!on || cam.s > .45) return;
    const [lx, ly] = toScreen(cam, VP[0], VP[1] - 30), q = Math.floor(p * 2);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], toScreen(cam, 0, VP[1])[1] - ART[1] - 2); ctx.clip();
    for (let j = 0; j < 3; j++) {
      if ((q + j) % 2) continue;
      const r = 34 + 24 * j + 210 * cam.s + 7 * pulse(p), ring = new Path2D();
      ring.arc(lx, ly, r + 4.5, 0, Math.PI * 2); ring.moveTo(lx + r, ly); ring.arc(lx, ly, r, 0, Math.PI * 2, true);
      paperFill(ctx, T, ring, 'evenodd');
    }
    ctx.restore();
  }
  function flareRings(t, cam, p) {                                // the candle flares: two paper rings step out from the flame
    if (t < B.flare[0] || t >= B.flare[1]) return;
    const [lx, ly] = toScreen(cam, CANDLE[0], CANDLE[1] - 16), xq = p - pos(B.flare[0]), q = Math.min(3, Math.floor(xq * 2));
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], BLOCK_TOP - ART[1]); ctx.clip();
    for (let j = 0; j < 2; j++) {
      const k = q - j; if (k < 0 || k > 2) continue;
      const r = (58 + 34 * k) * cam.s / 1.34, ring = new Path2D();
      ring.arc(lx, ly, r + 6, 0, Math.PI * 2); ring.moveTo(lx + r, ly); ring.arc(lx, ly, r, 0, Math.PI * 2, true);
      paperFill(ctx, T, ring, 'evenodd');
    }
    ctx.restore();
  }
  // P8 the warm corridor (he runs); P10 the re-inked corridor with the print at its end (he arrives, it turns dark, he steps back); P11 the push
  function corridor(t, warm) {
    const p = pos(t), x = p - pos(warm ? B.hall : B.exit), K = endK(t), pushing = t >= B.push, standing = !warm && t >= B.arrive[1];
    const u = standing ? 16 : stepper(2 * x, .6);
    const hf = seg(t, ...B.hallFlare);
    drawCorridor(ctx, T, warm
      ? { Z: ZH, u, seq: ['rose', 'peach'], candles: true, flame: Math.floor(p * 2), core: 'sun', sunK: pulse(p) + (hf > 0 && hf < 1 ? 2.5 * (1 - hf) : 0) }
      : { Z: ZH, u, k: pushing ? K2 / Math.max(K, 1) : 1, seq: ['rose', 'far'], candles: false, core: 'none' });
    if (!warm) endPrint(t, posterRect(K));
    if (!pushing) {
      const q = Math.floor(2 * x), f = 2 * x - q;
      clipArt(() => {
        if (standing) { const back = eo(seg(t, ...B.back)) - eo(seg(t, ...B.fwd)); drawRunner(ctx, 540, RUN_Y + 14 * back, RUN_H * (1 + .05 * back), 2, .2 * pulse(p)); }
        else drawRunner(ctx, 540, RUN_Y, RUN_H, q % 2, Math.sin(Math.PI * f));
      });
    }
  }
  // the cached opening print (no type, no bands), in two light states, and its dark face (the same screens re-inked at night)
  {
    const mk = (sunK, dark) => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
      paperSheet(c, T, 0, 0, W, H, .6); c.save(); c.beginPath(); c.rect(...ART); c.clip();
      drawHotel(c, T, S, dark ? { cam: CAM0, stars: 'poster', who: 'sun', sunK: sunK * .5, sunDrop: .55, dash: 0, plaque: SIGN, ringInk: { peach: 'far', rose: 'mid' }, lit: [0, 0, 0, 0, 0, 0, 0, 0] }
        : { cam: CAM0, stars: 'poster', who: 'sun', sunK, dash: 0, plaque: SIGN });
      c.restore();
      c.fillStyle = PAL.near; c.fillRect(ART[0], BLOCK_TOP, ART[2], ART[1] + ART[3] - BLOCK_TOP);   // its foot is the dark block, as on the sheet (G4)
      return cv;
    };
    POSTER = mk(0); POSTER_HI = mk(1); POSTER_DK = mk(0, true); POSTER_DK_HI = mk(1, true);
  }

  // ---------------- the printed band at the foot: the fixed narration block and its künye ----------------
  // v8 (G13): the block (x 40–1040, from y 1400 down to the paper border; the text lives in y 1400–1680) holds ONE sentence at a time.
  // A sentence is printed by one squeegee pull across the block in half a beat: ahead of the blade the previous sentence, behind it fresh
  // ink and the new one (both rows at once). When the scene's own full-sheet pull starts on the same beat, the block rides that blade.
  // Below the text area the block simply continues to the paper border: the foot of the sheet is flat dark ink on every frame (G4).
  // Hard rule (the film refuses to start otherwise): a sentence ends where the next one starts; the last one where the fade starts.
  // The series künye (2026-11-17: no header band at the top any more) is printed inside the block along the bottom of its text area
  // (y 1680 − inset): centred, small, letter-spaced caps in a muted peach (the block's own accent ink, about half its weight). Size /
  // inset / gap from script/series.json. The sentences keep ≥ gap px clear of its cap height (rows with their descenders); if one would
  // not, the one centre line of all sentences moves up just enough, and the film refuses to start if a row then leaves the text area.
  const SER = data.series.header;
  if (SER.place !== 'block-bottom' || 'y' in SER || !SER.block || BLOCK.some((v, i) => v !== SER.block[i])) throw new Error('script/series.json: the künye must be place "block-bottom" on this block (re-run tools/gen_lines.mjs)');
  const FOOT = [40, BLOCK_TOP, 1000, ART[1] + ART[3] - BLOCK_TOP];
  const TEXT_Y1 = 1700, CX = 528, CAP_W = 2 * (936 - CX);   // rows centred on x 528, ≤ 816 px wide → inside x 120–936
  const SIG = { text: tx('sig'), size: SER.size, y: BLOCK[1] + BLOCK[3] - SER.inset, ls: 4, ink: '#90715c' };   // ink: PAL.peach at 55 % on PAL.near
  { ctx.save(); setFont(ctx, 600, SIG.size, 'semi-expanded'); ctx.letterSpacing = SIG.ls + 'px'; ctx.textBaseline = 'alphabetic'; const m = ctx.measureText(SIG.text);
    SIG.w = m.width - SIG.ls; SIG.cap = SIG.y - m.actualBoundingBoxAscent; SIG.box = [540 - SIG.w / 2, SIG.cap, 540 + SIG.w / 2, SIG.y + Math.max(0, m.actualBoundingBoxDescent)]; ctx.restore(); }
  if (SIG.box[0] < 60 || SIG.box[2] > 940 || SIG.box[3] > TEXT_Y1) throw new Error(`künye ${SIG.box.map(Math.round)}: outside the safe area`);
  const ROW_Y1 = SIG.cap - SER.gap;                                  // the lowest row's ink (descenders included) ends here at the latest
  const STY = { s1: { w: 700, st: 'condensed', ls: '0.6px', ink: PAPER }, close: { w: 700, st: 'condensed', ls: '1px', ink: PAPER } };
  const fontOf = (c, k, size) => { setFont(c, STY[k].w, size, STY[k].st); c.letterSpacing = STY[k].ls; };
  const halfAfter = (t0) => at(1, 1 + pos(t0) + .5);
  const same = (a, b) => Math.abs(a - b) < 1e-6;
  const CARDS = data.narration.lines.map(n => {
    if (n.slot !== 's1') throw new Error(`narration.json ${n.id}: v8 has one slot, "s1"`);
    if (!['cumle1', 'cumle2', 'kapanis'].includes(n.role)) throw new Error(`narration.json ${n.id}: role must be cumle1 | cumle2 | kapanis`);
    if (n.rows.length > 2) throw new Error(`narration.json ${n.id}: a sentence is at most two rows`);
    const L = { id: n.id, kind: n.role === 'kapanis' ? 'close' : 's1', t0: at(n.bar, n.beat), end: at(n.bar, n.beat + n.bars_hold * 4) };
    L.rows = n.rows.map((r, j) => ({ id: `${n.id}.${j + 1}`, text: r.text, key: r.key, end: L.end }));
    if (n.rows.some(r => !same(at(r.bar, r.beat), L.t0))) throw new Error(`narration.json ${n.id}: the rows print together`);
    return L;
  }).sort((a, b) => a.t0 - b.t0);
  const lead = (size) => Math.round(size * 1.13);
  const rowW = (k, size, text) => { fontOf(ctx, k, size); return ctx.measureText(text).width; };
  ctx.save();
  // 2026-11-17 (batch re-render v2): each sentence takes the largest size from MAX_SIZE down to MIN_SIZE at which its own rows fit CAP_W
  // (one sentence alone in the block read small at a common 54 px; s3a, s5a and s5b keep a smaller size because of their long rows).
  // The künye gap rule below still applies to every sentence.
  const MIN_SIZE = 54, MAX_SIZE = 64;
  const fitSize = (c) => { for (let size = MAX_SIZE; size >= MIN_SIZE; size--) if (!c.rows.some(r => rowW('s1', size, r.text) > CAP_W)) return size; return 0; };
  for (const c of CARDS) if (c.kind === 's1' && !(c.fit = fitSize(c))) throw new Error(`narration.json ${c.id}: a sentence does not fit the block in two rows at ≥ ${MIN_SIZE} px (the text is not changed here)`);
  const SIZE = Math.min(...CARDS.filter(c => c.kind === 's1').map(c => c.fit));   // the smallest sentence size (the closing line's floor)
  let MIDY = BLOCK[1] + BLOCK[3] / 2;                                // the sentences' one centre line (moved up only if the künye needs it)
  const inkLow = (c) => Math.max(...c.rows.map(r => Math.max(r.box[3], r.y + r.desc)));
  function placeRows(c) {
    const size = c.size; fontOf(ctx, c.kind, size);
    const n = c.rows.length, top = MIDY - (lead(size) * (n - 1) + size * .96) / 2;
    c.rows.forEach((r, j) => {
      const m = ctx.measureText(r.text); r.w = m.width; r.desc = m.actualBoundingBoxDescent; r.x = CX - r.w / 2;
      if (r.key) { const q = r.text.indexOf(r.key); r.pre = r.text.slice(0, q); r.post = r.text.slice(q + r.key.length); r.wPre = ctx.measureText(r.pre).width; r.wKey = ctx.measureText(r.key).width; }
      r.y = top + size * .74 + j * lead(size); r.box = [r.x, r.y - size * .74, r.x + r.w, r.y + size * .22];
    });
  }
  CARDS.forEach((c, i) => {
    c.in = [c.t0, halfAfter(c.t0)];
    const until = i + 1 < CARDS.length ? CARDS[i + 1].t0 : B.fade[0];
    if (!same(c.end, until)) throw new Error(`narration.json ${c.id}: ends at ${c.end.toFixed(3)}, but ${i + 1 < CARDS.length ? 'the next sentence' : 'the fade'} starts at ${until.toFixed(3)}`);
    let size = c.fit;
    if (c.kind === 'close') { size = 84; while (size > SIZE && rowW('close', size, c.rows[0].text) > CAP_W) size -= 2; }
    c.size = size; placeRows(c);
  });
  const LIFT = Math.max(0, Math.ceil(Math.max(...CARDS.map(inkLow)) - ROW_Y1));
  if (LIFT) { MIDY -= LIFT; CARDS.forEach(placeRows); }
  for (const c of CARDS) for (const r of c.rows)
    if (r.box[0] < 60 || r.box[2] > 940 || Math.max(r.box[3], r.y + r.desc) > ROW_Y1 || r.box[1] < BLOCK_TOP + 12) throw new Error(`${r.id}: outside the text area / safe area, or closer than ${SER.gap} px to the künye (cap ${SIG.cap.toFixed(1)})`);
  const KUNYE = { y: SIG.y, size: SIG.size, cap: +SIG.cap.toFixed(1), ink: SIG.ink, box: SIG.box.map(Math.round), lift: LIFT, mid: MIDY, clear: +(SIG.cap - Math.max(...CARDS.map(inkLow))).toFixed(1), lowest: CARDS.reduce((a, c) => inkLow(c) > inkLow(a) ? c : a).id };
  ctx.restore();
  const wbox = (z) => [z[0] - 20, z[1] - 6, z[2] + 40, z[3] + 12];
  function paintRow(c, r, k, size) {
    fontOf(c, k, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    if (!r.key) { c.fillStyle = STY[k].ink; c.fillText(r.text, r.x, r.y); return; }
    c.fillStyle = STY[k].ink; c.fillText(r.pre, r.x, r.y); c.fillText(r.post, r.x + r.wPre + r.wKey, r.y);
    c.fillStyle = PAL.peach; c.fillText(r.key, r.x + r.wPre, r.y);
  }
  function bandInk(box) {                                   // the near ink, opaque, with a sliver of bare paper above
    paperFill(ctx, T, rectPath(box[0], box[1] - 4, box[2], 4));
    ink(ctx, { path: rectPath(...box) }, { color: PAL.near, reg: [1.2, -.6], sheen: 1, lw: 1.8 });
  }
  const drawRows = (c) => { for (const r of c.rows) ink(ctx, { paint: (cc) => paintRow(cc, r, c.kind, c.size) }, { color: STY[c.kind].ink, reg: [.9, -.6] }); };
  function drawBands(t, sweep) {
    const sq = [];
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(...ART); ctx.clip();
    bandInk(FOOT);
    const ci = CARDS.findLastIndex(c => t >= c.t0);
    if (ci >= 0) {
      const c = CARDS[ci], prev = CARDS[ci - 1], pc = seg(t, ...c.in);
      if (pc < 1) {                                          // the pull that prints this sentence
        const shared = sweep && same(sweep.t0, c.t0), bx = wbox(BLOCK);
        const reg = shared ? sweep.reg : wipeRegion(bx, 'right', pc, 70 + ci, 26, 5);
        if (prev) { ctx.save(); ctx.clip(inverse(reg), 'evenodd'); drawRows(prev); ctx.restore(); }   // ahead of the blade: the previous sentence
        ctx.save(); ctx.clip(reg); bandInk(BLOCK); drawRows(c); ctx.restore();                        // behind it: fresh ink, the new sentence
        if (!shared && pc > 0) sq.push({ x: wipeFront(bx, 'right', pc, 26), y0: BLOCK[1], y1: BLOCK[1] + BLOCK[3], color: PAL.near });
      } else drawRows(c);
    }
    if (opts.sig !== false)                                  // the künye, after the block and its sentence (a pull re-inks the block), before the fade
      ink(ctx, { paint: (c) => { setFont(c, 600, SIG.size, 'semi-expanded'); c.letterSpacing = SIG.ls + 'px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(SIG.text, 540 - SIG.w / 2, SIG.y); } }, { color: SIG.ink, reg: [.9, -.6] });
    ctx.restore();
    return sq;
  }
  // the end (G5): the whole sheet goes down to the near ink as one transparent glaze of that ink, laid over two and a half beats with
  // an ease in and out — every value darkens together, so nothing bright is left to close last. Then flat near ink inside the paper border.
  function drawFade(t) {
    const pf = seg(t, ...B.fade); if (pf <= 0) return;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = pf >= 1 ? 1 : eio(pf); ctx.fillStyle = PAL.near; ctx.fillRect(...ART); ctx.restore();
  }

  // ---------------- render ----------------
  const BOX = [0, 0, W, H];
  function render(t) {
    t = clamp(t, 0, DUR);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    paperSheet(ctx, T, 0, 0, W, H, .6);
    let si = SCENES.findLastIndex(sc => t >= sc.t0); const sc = SCENES[si];
    const sweeping = sc.sweep && t < sc.t1, ps = sweeping ? seg(t, sc.t0, sc.t1) : 1;
    ctx.save(); ctx.beginPath(); ctx.rect(...ART); ctx.clip();
    const sweepReg = sweeping ? wipeRegion(BOX, sc.sweep.dir, ps, 40 + si, 60, 8) : null;
    if (sweeping) {
      draw[SCENES[si - 1].id](t);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clip(sweepReg); draw[sc.id](t); ctx.restore();
    } else draw[sc.id](t);
    ctx.restore();
    if (sc.id === 'run' && t >= B.push) { ctx.save(); ctx.beginPath(); ctx.rect(...ART); ctx.clip(); endPrint(t, posterRect(endK(t))); ctx.restore(); walker(t); }   // the push: the print outgrows the art area
    const bsq = drawBands(t, sweeping ? { reg: sweepReg, t0: sc.t0, dir: sc.sweep.dir } : null);
    drawFade(t);
    inkFinish(ctx, T, 0, 0, W, H, .6, 1);
    for (const q of bsq) squeegee(ctx, [q.x + 6, q.y0 - 14], [q.x + 6, q.y1 + 14], [1, 0], { color: q.color, beads: q.beads, roll: q.x / 24, handle: .45, scale: 1, bead: 16, seed: 4 });
    if (sweeping && ps > 0 && sc.blade !== false) {
      const d = sc.sweep.dir, f = wipeFront(BOX, d, ps, 60), o = { beads: sc.sweep.beads, roll: f / 30, handle: .4, scale: 1.4, bead: 26, seed: 3 };
      if (d === 'down') squeegee(ctx, [-30, f + 8], [W + 30, f + 8], [0, 1], o);
      else if (d === 'up') squeegee(ctx, [-30, f - 8], [W + 30, f - 8], [0, -1], o);
      else if (d === 'right') squeegee(ctx, [f + 8, -30], [f + 8, H + 30], [1, 0], o);
      else squeegee(ctx, [f - 8, -30], [f - 8, H + 30], [-1, 0], o);
    }
    if (t >= B.logo[0]) drawEndLogo(ctx, seg(t, ...B.logo), pos(t) - pos(B.logo[0]));   // over the finished fade (flat near ink inside the paper border)
  }

  // ---------------- texts (readcheck / textcheck) ----------------
  // Every text from its first ink to its own end; nothing once the fade has started. The poster title is timed (read) on the cover framing
  // until texts.json "to"; after that, while the push carries it, it is reported pass:true only while it is wholly visible (inside the art
  // above the block) — partly out of the frame it is not reported. The künye: its box inside the block.
  const LOGOBOX = logoBoxes(ctx);
  function texts(t) {
    const out = [], add = (id, text, b, pass) => out.push({ id, text, x0: b[0], y0: b[1], x1: b[2], y1: b[3], ...(pass ? { pass: true } : {}) });
    const on = (id) => { const [a, b] = span(id); return t >= a && t < b; };
    if (t >= B.logo[0]) { for (const q of LOGOBOX) add(q.id, q.text, q.box, true); return out; }   // the end card: brand, not timed
    if (t >= B.fade[0]) return out;
    if (opts.sig !== false && on('sig')) add('sig', SIG.text, SIG.box);
    const pb = [PLAQUE[0] + 14, PLAQUE[1] + 8, PLAQUE[0] + PLAQUE[2] - 14, PLAQUE[1] + PLAQUE[3] - 8];
    const vis = (b) => b[0] >= ART[0] && b[2] <= ART[0] + ART[2] && b[1] >= ART[1] && b[3] <= BLOCK_TOP - 4;
    const onPoster = t < B.dark || (t < B.road);                      // the poster (and its dark re-ink) is the picture until 4.1
    if (onPoster) {
      const V = posterView(t), vb = b => [V.x + V.k * b[0], V.y + V.k * b[1], V.x + V.k * b[2], V.y + V.k * b[3]];
      for (const k of ['hotel', 'california', 'artist']) { const b = vb(TB[k]); if (on(k)) add(k, tx(k), b); else if (vis(b)) add(k, tx(k), b, true); }
      const a = toScreen(CAM0, pb[0], pb[1]), c = toScreen(CAM0, pb[2], pb[3]), b = vb([a[0], a[1], c[0], c[1]]); if (vis(b)) add('sign0', tx('sign0'), b, true);
    }
    const board = (id, cam) => { const a = toScreen(cam, pb[0], pb[1]), b = toScreen(cam, pb[2], pb[3]); return [a[0], a[1], b[0], b[1]]; };
    if (on('plaque2')) add('plaque', tx('plaque2'), board('plaque2', camRoad(t)));
    if (on('plaque3')) add('plaque3', tx('plaque3'), board('plaque3', camStop(t)));
    if (t >= B.night && t < B.exit) { const b = board('sign9', camNight(t)); if (vis(b)) add('sign9', tx('sign0'), b, true); }
    for (const c of CARDS) for (const r of c.rows) if (t >= c.t0 && t < c.end) add(r.id, r.text, r.box);
    return out;
  }

  // ---------------- events (beatcheck): every move's start and end, from the same table ----------------
  const EV = [], ev = (t, type) => { if (t <= DUR + 1e-6) EV.push({ t: +t.toFixed(6), type }); };
  for (const sc of SCENES) if (sc.sweep) { ev(sc.t0, 'sweep'); ev(sc.t1, 'sweep_end'); }
  for (const [k, type] of [['drift', 'cam'], ['dive', 'cam'], ['sunSink', 'sun'], ['roadArrive', 'cam'], ['bellIn', 'cam'], ['bellStep', 'cam'], ['bellStep2', 'cam'], ['plaque', 'pull'], ['farFlare', 'flare'], ['womanIn', 'pull'], ['flare', 'flare'],
    ['refl', 'pull'], ['hallFlare', 'flare'], ['tilt', 'cam'], ['nightFlare', 'flare'], ['arrive', 'cam'], ['darkPrint', 'pull'], ['back', 'step'], ['fwd', 'step'], ['fade', 'fade'], ['logo', 'logo']]) { ev(B[k][0], type); ev(B[k][1], type + '_end'); }
  ev(B.push, 'cam'); ev(B.end, 'cam_end'); ev(B.slip, 'slip'); ev(B.slip2, 'slip'); ev(B.windows, 'light'); ev(B.shimmer, 'light'); ev(B.halt, 'step'); ev(B.allLit, 'light');
  for (const q of B.pour) { ev(q[0], 'pour'); ev(q[1], 'pour_end'); }
  for (const c of CARDS) { ev(c.in[0], 'caption'); ev(c.in[1], 'caption_end'); ev(c.end, 'caption_out'); }
  for (const tb of TL.beats) if (tb < B.fade[1] - 1e-6) ev(tb, 'pulse');                             // the light, the steps, the bell: on every beat
  EV.sort((a, b) => a.t - b.t);

  return { render, texts, DUR, EV, M, CARDS, SIZE, contrast, KUNYE };
}
