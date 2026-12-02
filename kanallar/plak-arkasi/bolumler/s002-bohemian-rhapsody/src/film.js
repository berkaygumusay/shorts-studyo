// film.js · "Bohemian Rhapsody" (Şarkıların Hikâyeleri No. 002, art-deco) · v2 (G13 + G14):
// one sentence at a time in the block, and every sentence gets its own picture, with an event in every bar.
// Every time is read from timeline.json as (bar, beat) through TL.at; drifts and decays are in beats (pos). The only seconds left are
// the style's filament curve theatre.js bulbLevel() (1.6× flash settling in ~0.18 s, STYLE.md §5) — a property of a bulb, not of the music.
// Every on-screen string comes from script/narration.json, script/texts.json or script/series.json.
//
// One opera house. The house camera never cuts: it pushes, tilts and dollies along the axis (a zoom about x = 540 + a vertical travel).
// The stage camera inside cuts twice, each hidden under light: 10.4 (the opera flash) and 14.1 (the light cut).
//  1 s1a  the poster (cover), pushing toward the curtain · 1.2 title sheen · 2.1 a follow spot hits the velvet
//  2 s1b  close on the curtain: a shadow behind it (2.4) splits in two (3.1), one turns away (3.3)
//  3 s2a  tilt up, tight on the crown dial alone: the needle runs the six sections (4.3–5.1), each bulb igniting, snaps back (5.2)
//  4 s2b  down to the curtain and apron: a programme ribbon unrolls wider than the house (5.4.5), nine footlights (6.1–7.1)
//  5 s3a  7.3 the ribbon rolls in, the curtain splits, the camera passes through the seam: the son and his mother (8.1–9.1)
//  6 s3b  9.2 the back-wall fan splits in two and swings down: a lit doorway, wind; he turns and walks away into it (9.3–10.3)
//  7 s4a  10.4 flash: the opera — chorus tiers rise (11.1–11.3), the scales tip on every beat (11.2–12.2)
//  8 s4b  12.3 in close: fists, thunderbolts; 13.1 the gong — the chorus sinks, he bows, the camera pulls back
//  9 s5a  14.1 light cut: an empty stage, a microphone and a closed grand piano; 15.2 (piano + bass enter in the recording) its lid opens
// 10 s5b  15.4 close on the microphone: the son's shadow grows on the fan behind it (the author put himself in), 16.2 lifts its head
// 11 s6a  17.2 the camera pulls back out, the curtain closes, the bulbs go out in reverse; 18.2 the house dims, two leaves shut.
import { makeTL, filmEnd } from './timeline.js';
import * as D from './deco.js';
import * as TH from './theatre.js';
import * as ST from './stage.js';
import { LOGO, drawEndLogo, logoBoxes } from './endlogo.js';
const { clamp, lerp, gline, goldGrad } = D;

export function makeFilm(canvas, data, opts = {}) {
  const g = canvas.getContext('2d');
  const TL = makeTL(data.timeline), at = TL.at, pos = TL.pos, END = TL.dur, W = 1080, H = 1920, CX = 540, YC = 780;
  const DUR = filmEnd(TL, data.narration.fade);   // 2026-11-18: the film's length = END + fade.tail_beats (the logo holds ~2 s); the fade and camera keys stay on END
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const eio = D.eio, eo = D.eo;
  const hb = (bar, beat) => [at(bar, beat), at(bar, beat + .5)];                 // a half-beat move starting on (bar, beat)
  const pulse = (p) => { const f = p - Math.floor(p); return f < .12 ? f / .12 : Math.pow(1 - (f - .12) / .88, 2.4); };
  const settle = (m) => { if (m <= 0) return 0; if (m >= 1) return 1; if (m < .72) return eio(m / .72) * 1.045; return 1.045 - .045 * D.ss((m - .72) / .28); };
  const halfAfter = (t0) => at(1, 1 + pos(t0) + .5);
  const beatsAfter = (t0, n) => at(1, 1 + pos(t0) + n);
  const X = Object.fromEntries(data.texts.texts.map(q => [q.id, q])), tx = id => X[id].text;
  const span = id => [X[id].from ? at(...X[id].from) : -1, at(...X[id].to)];
  const A = (list) => list.map(([b, q]) => at(b, q));

  // ---------------- schedule: one table of bars and beats ----------------
  const B = {
    sheen1: [at(1, 2), at(1, 3)], spot1: at(2, 1),
    shadow: [at(2, 4), at(3, 1)], split: hb(3, 1), turnAway: hb(3, 3), shadowOut: [at(4, 1), at(4, 2)],
    chase: A([[4, 3], [4, 3.5], [4, 4], [4, 4.5], [5, 1]]), back: hb(5, 2),
    ribbon: [at(5, 4.5), at(6, 1)], ribbonIn: [at(7, 2), at(7, 3)],
    foot: A([[6, 1], [6, 1.5], [6, 2], [6, 2.5], [6, 3], [6, 3.5], [6, 4], [6, 4.5], [7, 1]]),
    open: [at(7, 3), at(7, 4)], arrive: at(8, 1),
    step: hb(8, 1), mouth: hb(8, 2), confess: hb(8, 3), narrow: hb(8, 4), reach: hb(9, 1),
    fold: [at(9, 2), at(9, 3)], turn: hb(9, 3), walk: [hb(9, 4), hb(10, 1), hb(10, 2), hb(10, 3)], momReach: hb(9, 4),
    opera: at(10, 4), rows: [hb(11, 1), hb(11, 2), hb(11, 3)], scalesIn: [at(10, 4.5), at(11, 1.5)],
    tips: [[11, 2, 1], [11, 3, -1], [11, 4, 1], [12, 1, -1], [12, 2, 1]].map(([b, q, s]) => ({ t: hb(b, q), s })),
    rock: at(12, 3), fists: hb(12, 3), bolts: [[12, 3, -1], [12, 3.5, 1], [12, 4, -1], [12, 4.5, 1]].map(([b, q, s]) => ({ t: hb(b, q), s })),
    calm: at(13, 1), down: [at(13, 1), at(13, 2)], level: [at(13, 1), at(13, 2)], lift: [at(13, 2), at(13, 4)], sink: [at(13, 1), at(13, 3)], gong: [at(13, 1), at(13, 3)],
    cut: hb(14, 1), micOn: at(14, 1.5), pianoOn: at(14, 3), flare: at(15, 1), lid: [at(15, 2), at(15, 3)],
    ghost: [at(15, 4), at(16, 1)], lookUp: [at(16, 2), at(16, 3)], chase5: at(16, 3), ghostReach: [at(16, 3), at(16, 4)], micFlare: at(17, 1),
    out: [at(17, 2), at(17, 3)], close: [at(17, 2.5), at(17, 3.5)],
    off: A([[17, 4], [17, 4], [17, 4.5], [17, 4.5], [18, 1], [18, 1.5]]),     // crown bulbs 6 → 1
    footOff: at(18, 1), seamDie: hb(18, 1.5),
    fade: [at(...data.narration.fade.from), at(...data.narration.fade.to)],
  };
  if (!(B.fade[0] > B.off[5] && B.fade[1] > B.fade[0] && B.fade[1] <= END + 1e-6)) throw new Error('narration.json fade: must start after the last bulb goes out and end inside the film');
  B.logo = [B.fade[1], beatsAfter(B.fade[1], LOGO.inBeats)];          // the series logo on the dark ground (G5 logo space): from fade.to, in over half a beat
  // the six sections light as the story reaches them: intro (lit from the first frame), ballad 8.1, solo 10.4, opera 10.4.5, hard rock 12.3, outro 13.1
  const IGN = [-10, B.arrive, at(10, 4), at(10, 4.5), B.rock, B.calm];
  // the needle: (time, section) moves, each a half-beat mechanical step. 4.3–5.1 it runs the whole song once (Mercury wrote all six), 5.2 back to one.
  const NEEDLE = [...B.chase.map((t, i) => [t, i + 1]), [B.back[0], 0], [B.open[0], 1], [at(10, 4), 2], [at(10, 4.5), 3], [B.rock, 4], [B.calm, 5]];
  function needle(t) { let n = 0; for (const [t0, k] of NEEDLE) { if (t < t0) break; n = lerp(n, k, settle(seg(t, t0, halfAfter(t0)))); } return n; }
  function lit(t, crown) {
    const L = IGN.map((t0) => TH.bulbLevel(t - t0));
    if (crown) {   // the run of screen 3: each bulb ignites as the needle reaches it, all drop out together on 5.2 (relay)
      for (let i = 1; i < 6; i++) if (t >= halfAfter(B.chase[i - 1]) && t < B.back[0]) L[i] = Math.max(L[i], TH.bulbLevel(t - halfAfter(B.chase[i - 1])));
      for (let i = 0; i < 6; i++) { const k = 5 - i, toff = B.off[i]; if (t >= toff) L[k] *= 1 - seg(t, toff, beatsAfter(toff, .2)); }
    }
    return L;
  }
  const RAYS = (t) => .012 * pos(t);   // the sunburst rays turn very slowly, 0.012 rad per beat (wrapped in the drawing code)
  const beatGlow = (t) => .12 * pulse(pos(t));
  const footLit = (t) => B.foot.map(t0 => TH.bulbLevel(t - t0) * (1 - seg(t, B.footOff, beatsAfter(B.footOff, .2))));

  // ---------------- cameras ----------------
  // House camera: screen x = 540 + (x − 540)·s, screen y = 780 + (y − wy)·s (wy = the world y at the picture's centre line).
  // Inside: the stage is drawn in stage coordinates = screen pixels at the full push (S_IN, WY_IN: the opening's top edge just above the
  // frame, its floor under the block); a second, stage camera (z, sy) moves inside the stage the same way.
  // 2026-11-17 (block at y 1400): the opening is 542 px tall, so the full push is ×2.66 (its floor lands on y ≈ 1432, under the block).
  // The stage is framed by one fixed stage-to-screen step STF: ×1.1 about the axis, the figures' floor line (stage y 1196) on y 1360,
  // so the people stand just above the block and the stage fills the taller picture (applied before the stage camera).
  const S_IN = (1400 + 32 + 10) / (TH.OPEN.y1 - TH.OPEN.y0), WY_IN = TH.OPEN.y0 + (YC + 10) / S_IN;
  const STF = { k: 1.1, oy: 1360 - ST.STAND * 1.1 };
  // keys: [time, a, b, ease]; between keys a (scale) is interpolated in log space, b linearly; 'io' = firm ease, 'lin' = steady drift,
  // a key at the same time as the previous one is a cut (only under a flash or a blackout)
  const CAM = [
    [0, 1, 780], [at(2, 2), 1.045, 800, 'lin'], [at(2, 4), 1.3, 940, 'io'], [at(3, 1), 2.8, 1190, 'io'], [at(3, 4.5), 2.94, 1192, 'lin'],
    [at(4, 1.5), 2.5, 316, 'io'], [at(5, 4.5), 2.64, 325, 'lin'], [at(6, 1.5), 1.3, 980, 'io'], [at(7, 3), 1.38, 972, 'lin'],
    [B.arrive, S_IN, WY_IN, 'io'], [B.out[0], S_IN, WY_IN, 'lin'], [B.out[1], 1, 780, 'io'], [END + 1, 1, 780, 'lin'],
  ];
  const SCAM = [
    [0, 1, 780], [B.arrive, 1, 780, 'lin'], [B.fold[0], 1.16, 830, 'lin'], [B.walk[0][0], 1.17, 830, 'lin'], [B.opera, 1.36, 830, 'io'],
    [B.opera, .94, 770, 'cut'], [B.rock, 1.04, 780, 'lin'], [B.fists[1], 1.45, 880, 'io'], [B.calm, 1.52, 884, 'lin'], [B.gong[1], 1.0, 790, 'io'],
    [B.cut[0], .98, 786, 'lin'], [B.cut[0], 1.16, 800, 'cut'], [B.ghost[0], 1.0, 780, 'lin'], [B.ghost[1], 1.38, 700, 'io'], [B.out[0], 1.5, 690, 'lin'],
    [B.out[1], 1, 780, 'io'], [END + 1, 1, 780, 'lin'],
  ];
  function track(keys, t) {
    let i = keys.length - 1; while (i > 0 && keys[i][0] > t) i--;
    while (i + 1 < keys.length && keys[i + 1][0] === keys[i][0] && t >= keys[i + 1][0]) i++;
    const k0 = keys[i], k1 = keys[i + 1]; if (!k1) return { s: k0[1], y: k0[2] };
    if (k1[3] === 'cut') return { s: k0[1], y: k0[2] };
    const u = (k1[3] === 'io' ? eio : (x) => x)(seg(t, k0[0], k1[0]));
    return { s: Math.exp(lerp(Math.log(k0[1]), Math.log(k1[1]), u)), y: lerp(k0[2], k1[2], u) };
  }
  const cam = (t) => { const c = track(CAM, t); return { s: c.s, wy: c.y }; };
  const scam = (t) => { const c = track(SCAM, t); return { z: c.s, sy: c.y }; };
  const setCam = (c) => g.setTransform(c.s, 0, 0, c.s, CX * (1 - c.s), YC - c.wy * c.s);
  const toScr = (c, x, y) => [CX + (x - CX) * c.s, YC + (y - c.wy) * c.s];
  function setStageT(c, sc) {   // stage point → (stage camera) → stage coords → world (inverse of the full push) → screen (house camera)
    const k = c.s / S_IN, ty = YC + (WY_IN - c.wy) * c.s - YC * k;
    g.setTransform(k, 0, 0, k, CX * (1 - k), ty);
    g.transform(STF.k, 0, 0, STF.k, CX * (1 - STF.k), STF.oy);
    g.transform(sc.z, 0, 0, sc.z, CX * (1 - sc.z), YC - sc.sy * sc.z);
  }

  // ---------------- the stage (behind the curtain), stage coordinates ----------------
  const MAN_H = 560, MOM_H = 500, MOM_X = 320;
  function stage(t) {
    const p = pos(t), L = lit(t, false);
    const fold = eio(seg(t, ...B.fold)) * (t < B.opera ? 1 : 0);
    let chase = -1;
    if (t >= B.chase5) chase = Math.floor(2 * p) % 6;                 // 16.3 on: a slow relay chase round the fan
    ST.backWall(g, L, { rot: RAYS(t), chase, fold, door: { light: fold, phase: p } });
    ST.floor(g);
    if (t < B.opera) {                                                  // 5–6: the confession, then the door
      const steps = B.walk.reduce((a, s) => a + settle(seg(t, ...s)), 0), w = steps / 4;
      const sx = 660 - 130 * settle(seg(t, ...B.step)), mx = lerp(sx, 540, w), my = lerp(ST.STAND, ST.DOOR.base + 14, w), mh = lerp(MAN_H, 290, w);
      const conf = eio(seg(t, ...B.confess)), turnK = eio(seg(t, ...B.turn)), back = turnK > .5;
      const stride = steps > 0 && steps < 4 ? (Math.floor(steps) % 2 ? -1 : 1) * Math.sin(Math.PI * (steps % 1)) : 0;
      const narrow = eio(seg(t, ...B.narrow));
      ST.spot(g, MOM_X, .45 + .25 * narrow, { w: 130, warm: 1, y: ST.STAND - 22 });
      ST.spot(g, mx, (1 + .08 * pulse(p)) * (1 - .6 * w), { w: lerp(170, 120, narrow) * (1 - .4 * w), y: my - 6 });
      if (narrow > 0) D.glow(g, mx, 760, 460, '#a8202b', .32 * narrow * (1 - eio(seg(t, ...B.fold))));   // 8.4: the confession colours the stage (the curtain's crimson)
      ST.mother(g, MOM_X - 34 * eio(seg(t, ...B.mouth)), ST.STAND - 20, MOM_H, { mouth: eio(seg(t, ...B.mouth)), reach: Math.max(eio(seg(t, ...B.reach)) * (1 - .4 * eio(seg(t, ...B.fold))), eio(seg(t, ...B.momReach))) });
      ST.wind(g, fold, p);
      const turn = back ? 0 : lerp(-.35, .6, turnK * 2);
      ST.man(g, mx, my, mh, {
        bow: back ? .1 : lerp(.15, .85, conf), turn, back, stride,
        armL: back ? [.1, .1] : [lerp(.12, .32, conf), lerp(.1, -1.05, conf)], armR: back ? [.1, .1] : [lerp(.12, .32, conf), lerp(.1, -1.05, conf)],
      }, { lit: 1 - .5 * w, dark: .55 * w });                          // into the light of the door he becomes a silhouette
    } else if (t < B.cut[1]) {                                          // 7–8: the opera, the rebellion, the calm
      const sink = eio(seg(t, ...B.sink)), mouth = .55 + .45 * pulse(p * 2);
      ST.choir(g, B.rows.map((r, i) => ({ rise: eo(seg(t, ...r)) * (1 - sink), sway: swayAt(t) * (i % 2 ? -1 : 1), mouth: t < B.calm ? mouth : mouth * (1 - sink) })));
      ST.spot(g, 540, 1 + .1 * pulse(p) + (t >= B.rock && t < B.calm ? .25 * pulse(p * 2) : 0));
      ST.scales(g, { tilt: tiltAt(t) * (1 - eio(seg(t, ...B.level))), drop: eio(seg(t, ...B.scalesIn)) * (1 - eio(seg(t, ...B.lift))) });
      for (const b of B.bolts) { const k = t >= b.t[0] ? TH.bulbLevel(t - b.t[0]) * (1 - seg(t, beatsAfter(b.t[0], .15), beatsAfter(b.t[0], .6))) : 0; ST.bolt(g, b.s < 0 ? 250 : 830, 150, 960, b.s, k); }
      const up = eio(seg(t, ...B.fists)), down = eio(seg(t, ...B.down)), a = up * (1 - down);
      const arm = [lerp(1.0, 2.75, a) * (1 - down) + .08 * down, lerp(.25, .5, a) * (1 - down) + .05 * down];
      ST.man(g, 540, ST.STAND + 26 * down, MAN_H * (1 - .05 * down), { bow: lerp(.15, 0, a) + .9 * down, turn: t < B.rock ? clamp(tiltAt(t) * 1.6, -.4, .4) : 0, armL: arm, armR: arm });
      ST.rings(g, 540, ST.STAND - MAN_H * .6, seg(t, ...B.gong));
    } else {                                                            // 9–11: the empty stage, the piano, the microphone, the shadow
      const ghost = eio(seg(t, ...B.ghost));
      if (ghost > 0) { g.save(); g.beginPath(); g.rect(-400, -400, 1880, ST.FLOOR_Y + 400); g.clip(); g.globalAlpha = .82 * ghost; g.filter = 'blur(3px)';
        const reach = eio(seg(t, ...B.ghostReach));   // 16.3: the shadow reaches for the microphone
        ST.man(g, 620, ST.FLOOR_Y, lerp(330, 520, ghost), { bow: lerp(.8, .1, eio(seg(t, ...B.lookUp))), armL: [.1, .05], armR: [lerp(.1, 1.25, reach), lerp(.05, .35, reach)] }, { shadow: '#0a0605' }); g.restore(); }
      const lid = eio(seg(t, ...B.lid));
      ST.spot(g, 250, TH.bulbLevel(t - B.pianoOn) * (.55 + .35 * lid), { w: 230, warm: 1, y: ST.STAND - 26 });
      ST.piano(g, 470, ST.STAND - 18, { lid, glow: lid });
      const flare = TH.bulbLevel(t - B.flare);
      ST.spot(g, 680, TH.bulbLevel(t - B.micOn) * (t >= B.flare ? Math.max(1, flare) : 1) * (t >= B.micFlare ? Math.max(1, TH.bulbLevel(t - B.micFlare)) : 1) + .06 * pulse(p), { w: 150 });
      ST.mic(g, 680, ST.STAND);
    }
    if (t >= B.opera && t < beatsAfter(B.opera, .5)) { const k = TH.bulbLevel(t - B.opera) * (1 - seg(t, beatsAfter(B.opera, .06), beatsAfter(B.opera, .5))); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,232,186,${.6 * Math.min(k, 1.2)})`; g.fillRect(0, 0, W, H); g.restore(); }   // 10.4: the stage flashes (the opera begins)
    if (t >= B.cut[0] && t < B.micOn + .001) { const dim = .75 * eio(seg(t, ...B.cut)); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(6,5,4,${dim})`; g.fillRect(0, 0, W, H); g.restore(); }   // 14.1: a light cut
  }
  function tiltAt(t) { let a = 0; for (const q of B.tips) a = lerp(a, .2 * q.s, settle(seg(t, ...q.t))); for (const b of B.bolts) a = lerp(a, .26 * b.s, settle(seg(t, ...b.t))); return a; }
  function swayAt(t) { return tiltAt(t) / .2; }

  // ---------------- the house (world) ----------------
  const LAY = { sub: null };
  function house(t, c) {
    const p = pos(t);
    const open = eio(seg(t, ...B.open)) * (1 - eio(seg(t, ...B.close)));
    setCam(c);
    TH.background(g, 1, RAYS(t));
    if (open > 0) {                                                     // the stage, seen through the opening
      g.save(); g.beginPath(); g.rect(TH.OPEN.x0, TH.OPEN.y0, TH.OPEN.x1 - TH.OPEN.x0, TH.OPEN.y1 - TH.OPEN.y0); g.clip();
      setStageT(c, scam(t)); stage(t); g.restore(); setCam(c);
    }
    // the closed curtain: house light, the follow spot (2.1), a shadow behind it (2.4) that splits in two (3.1); one turns away (3.3)
    const shA = eio(seg(t, ...B.shadow)) * (1 - eio(seg(t, ...B.shadowOut))), sp = eio(seg(t, ...B.split)), ta = eio(seg(t, ...B.turnAway));
    const seamK = (t < B.open[0] ? .6 + .4 * pulse(p) : .8) * (1 - eio(seg(t, ...B.seamDie)));
    const houseUp = 1 - .65 * seg(t, B.footOff, B.seamDie[1]);
    TH.curtain(g, {
      open, up: houseUp, seam: seamK, sway: 1.4 * p,
      spot: t >= B.spot1 && t < B.shadowOut[1] ? { a: TH.bulbLevel(t - B.spot1) * (1 - eio(seg(t, ...B.shadowOut))), r: 200 } : null,
      shadows: shA > 0 ? [{ x: CX - 38 * sp - 30 * ta, a: shA, turn: -.25 * sp - .6 * ta }, { x: CX + 38 * sp, a: shA * sp, turn: .25 }] : [],
      shadowFig: (gg, s) => ST.man(gg, s.x, TH.OPEN.y1 - 54, 220, { bow: .3, turn: s.turn, armL: [.15, .1], armR: [.15, .1] }, { shadow: 'rgba(14,0,3,1)' }),
    });
    TH.proscenium(g);
    TH.ribbon(g, eio(seg(t, ...B.ribbon)) * (1 - eio(seg(t, ...B.ribbonIn))), 60 * p);
    TH.pelmet(g);
    const fl = footLit(t), up = clamp((3 - c.s) / 1.2);
    TH.footlights(g, fl.map(v => v * up));                             // the footlights fade out as the camera passes them (no pop)
    TH.entablature(g);
    TH.title(g, t >= B.sheen1[0] && t < B.sheen1[1] ? eio(seg(t, ...B.sheen1)) : null);
    LAY.sub = TH.subline(g, null);
    { const L = lit(t, true); L[0] += beatGlow(t); TH.dial(g, { lit: L, needle: needle(t) }); }
    TH.calmFoot(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------------- the fixed narration block and its künye (screen space) ----------------
  // v2 (G13): one lacquer card x 40–1040, y 1400–1680 (2026-11-17, Instagram preview) holds ONE sentence at a time, centred, ≤ 2 rows, one size for all.
  // The series künye (2026-11-17: no header band at the top any more) is a quiet line along the card's bottom edge: centred, small,
  // letter-spaced caps in a muted pale gold (the card's own gold, about half its weight). Size / inset / gap from script/series.json.
  // The sentences keep ≥ gap px clear of its cap height (rows with their descenders); if a sentence would not, the one centre line of
  // all sentences moves up just enough, and the film refuses to start if a row then leaves the card.
  // A sentence prints in a quarter beat from its (bar, beat) by a symmetric split from the axis (inside the opening: the fresh card and
  // the new sentence; outside: the old one), so there is never an empty card between sentences. Sentences of a pair alternate
  // ivory / pale gold; the closing line is larger with its gold words. Hard rule (the film refuses to start otherwise): a sentence ends
  // where the next one starts; the last one ends where the fade starts.
  const SER = data.series.header;
  const BLOCK = [40, 1400, 1000, 280], TEXT_Y1 = 1700, CAP_W = 800, PRINT = .25;
  if (SER.place !== 'block-bottom' || 'y' in SER || !SER.block || BLOCK.some((v, i) => v !== SER.block[i])) throw new Error('script/series.json: the künye must be place "block-bottom" on this block (re-run tools/gen_lines.mjs)');
  const SIG = { text: tx('sig'), size: SER.size, y: BLOCK[1] + BLOCK[3] - SER.inset, ls: 4, ink: '#86764f' };   // ink: #ecd08a at 55 % on the lacquer
  const INK = { cumle1: TH.P.ivory, cumle2: '#ecd08a', close: TH.P.ivory, key: '#f3d98b' };
  const fontOf = (k, size) => { TH.setFont(g, size, k === 'close' ? 700 : 500, '"Archivo"', 'condensed'); g.letterSpacing = k === 'close' ? '1px' : '-0.8px'; };   // 500 / −0.8 px: the widest row (s2a) fits 800 px at 54 px
  { g.save(); TH.setFont(g, SIG.size, 600, '"Archivo"', 'semi-expanded'); g.letterSpacing = SIG.ls + 'px'; g.textBaseline = 'alphabetic'; const m = g.measureText(SIG.text);
    SIG.w = m.width - SIG.ls; SIG.cap = SIG.y - m.actualBoundingBoxAscent; SIG.box = [CX - SIG.w / 2, SIG.cap, CX + SIG.w / 2, SIG.y + Math.max(0, m.actualBoundingBoxDescent)]; g.restore(); }
  if (SIG.box[0] < 60 || SIG.box[2] > 940 || SIG.box[3] > TEXT_Y1) throw new Error(`künye ${SIG.box.map(Math.round)}: outside the safe area`);
  const ROW_Y1 = SIG.cap - SER.gap;                                    // the lowest row's ink (descenders included) ends here at the latest
  const same = (a, b) => Math.abs(a - b) < 1e-6;
  const SENT = data.narration.lines.map(n => {
    if (n.slot !== 's1') throw new Error(`narration.json ${n.id}: v2 has one slot ("s1")`);
    if (!['cumle1', 'cumle2', 'kapanis'].includes(n.role)) throw new Error(`narration.json ${n.id}: role must be cumle1 | cumle2 | kapanis`);
    if (n.rows.length > 2) throw new Error(`narration.json ${n.id}: a sentence is at most two rows`);
    const L = { id: n.id, text: n.text, kind: n.role === 'kapanis' ? 'close' : n.role, t0: at(n.bar, n.beat), end: at(n.bar, n.beat + n.bars_hold * 4) };
    L.t1 = beatsAfter(L.t0, PRINT);
    L.rows = n.rows.map((r) => ({ text: r.text, key: r.key }));
    return L;
  }).sort((a, b) => a.t0 - b.t0);
  const lead = (size) => Math.round(size * 1.13);
  const rowW = (k, size, text) => { fontOf(k, size); return g.measureText(text).width; };
  g.save();
  // 2026-11-17 (batch re-render v2): each sentence takes the largest size from MAX_SIZE down to MIN_SIZE at which its own rows fit CAP_W
  // (one sentence alone in a 1000 × 280 card read small at a common 54 px; only s2a's 795 px row holds it at 54). The künye gap rule below
  // still applies to every sentence (the one centre line moves up if any would come too close; a row leaving the card stops the film).
  const MIN_SIZE = 54, MAX_SIZE = 64;
  const fitSize = (L) => { for (let size = MAX_SIZE; size >= MIN_SIZE; size--) if (!L.rows.some(r => rowW(L.kind, size, r.text) > CAP_W)) return size; return 0; };
  const WIDEST = Math.max(...SENT.filter(L => L.kind !== 'close').flatMap(L => L.rows.map(r => rowW(L.kind, MIN_SIZE, r.text))));
  for (const L of SENT) if (L.kind !== 'close' && !(L.fit = fitSize(L))) throw new Error(`narration.json ${L.id}: a row does not fit ${CAP_W} px at ${MIN_SIZE} px (widest ${WIDEST.toFixed(0)} px). The text is not changed here.`);
  const SIZE = Math.min(...SENT.filter(L => L.kind !== 'close').map(L => L.fit));   // the smallest sentence size (the closing line's floor)
  let MIDY = BLOCK[1] + BLOCK[3] / 2;                                  // the sentences' one centre line (moved up only if the künye needs it)
  const inkLow = (L) => Math.max(...L.rows.map(r => Math.max(r.box[3], r.y + r.desc)));
  function placeRows(L) {
    const size = L.size; fontOf(L.kind, size);
    const n = L.rows.length, y0 = MIDY - (n - 1) * lead(size) / 2 + size * .3;
    L.rows.forEach((r, j) => {
      const m = g.measureText(r.text); r.w = m.width; r.desc = m.actualBoundingBoxDescent; r.x = CX - r.w / 2; r.y = y0 + j * lead(size);
      if (r.key) { const q = r.text.indexOf(r.key); r.pre = r.text.slice(0, q); r.post = r.text.slice(q + r.key.length); r.wPre = g.measureText(r.pre).width; r.wKey = g.measureText(r.key).width; }
      r.box = [r.x, r.y - size * .74, r.x + r.w, r.y + size * .22];
    });
    L.box = [Math.min(...L.rows.map(r => r.box[0])), L.rows[0].box[1], Math.max(...L.rows.map(r => r.box[2])), L.rows[n - 1].box[3]];
  }
  SENT.forEach((L, i) => {
    const end = i + 1 < SENT.length ? SENT[i + 1].t0 : B.fade[0];
    if (!same(L.end, end)) throw new Error(`narration.json ${L.id}: ends at ${L.end.toFixed(3)}, but ${i + 1 < SENT.length ? 'the next sentence starts' : 'the fade starts'} at ${end.toFixed(3)}`);
    let size = L.fit;
    if (L.kind === 'close') { size = 84; while (size > SIZE && rowW('close', size, L.rows[0].text) > CAP_W) size -= 2; if (L.rows.length !== 1) throw new Error(`${L.id}: the closing line is one row`); }
    L.size = size; placeRows(L);
  });
  const LIFT = Math.max(0, Math.ceil(Math.max(...SENT.map(inkLow)) - ROW_Y1));
  if (LIFT) { MIDY -= LIFT; SENT.forEach(placeRows); }
  for (const L of SENT) for (const r of L.rows)
    if (r.box[0] < 60 || r.box[2] > 940 || Math.max(r.box[3], r.y + r.desc) > ROW_Y1 || r.box[1] < BLOCK[1] + 12) throw new Error(`${L.id}: a row is outside the block / safe area, or closer than ${SER.gap} px to the künye (cap ${SIG.cap.toFixed(1)})`);
  const KUNYE = { y: SIG.y, size: SIG.size, cap: +SIG.cap.toFixed(1), ink: SIG.ink, box: SIG.box.map(Math.round), lift: LIFT, mid: MIDY, clear: +(SIG.cap - Math.max(...SENT.map(inkLow))).toFixed(1), lowest: SENT.reduce((a, L) => inkLow(L) > inkLow(a) ? L : a).id };
  g.restore();
  const notch = (x0, y0, x1, y1, n) => [[x0 + n, y0], [x1 - n, y0], [x1 - n, y0 + n], [x1, y0 + n], [x1, y1 - n], [x1 - n, y1 - n], [x1 - n, y1], [x0 + n, y1], [x0 + n, y1 - n], [x0, y1 - n], [x0, y0 + n], [x0 + n, y0 + n]];
  function panel(box, { orn = true } = {}) {   // lacquer card: airbrushed from the upper left, double notched gold keyline
    const [x, y, w, h] = box, gr = g.createLinearGradient(x, y, x + w * .4, y + h);
    gr.addColorStop(0, '#16110c'); gr.addColorStop(.5, '#0a0806'); gr.addColorStop(1, '#070605');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    gline(g, notch(x + 8, y + 8, x + w - 8, y + h - 8, 12), { w: 2, closed: true, double: 4, bb: [x, y, x + w, y + h], sheen: .4 });
    if (orn) D.drawShape(g, [[CX, y - 1], [CX + 9, y + 8], [CX, y + 17], [CX - 9, y + 8]], { lw: 1.2 });
  }
  function paintSentence(L) {
    fontOf(L.kind, L.size); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    for (const r of L.rows) {
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(r.text, r.x + 2, r.y + 3);
      if (!r.key) { g.fillStyle = INK[L.kind]; g.fillText(r.text, r.x, r.y); continue; }
      g.fillStyle = INK[L.kind]; g.fillText(r.pre, r.x, r.y); g.fillText(r.post, r.x + r.wPre + r.wKey, r.y);
      g.fillStyle = INK.key; g.fillText(r.key, r.x + r.wPre, r.y);
    }
    g.letterSpacing = '0px';
  }
  function drawKunye() {                                              // after the card and its sentence (a print repaints the card), before the fade
    if (opts.sig === false) return;
    TH.setFont(g, SIG.size, 600, '"Archivo"', 'semi-expanded'); g.letterSpacing = SIG.ls + 'px'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = SIG.ink; g.fillText(SIG.text, CX - SIG.w / 2, SIG.y);
    g.letterSpacing = '0px';
  }
  function drawBands(t) { drawBlock(t); drawKunye(); }
  function drawBlock(t) {
    panel(BLOCK);
    const i = SENT.findLastIndex(L => t >= L.t0);
    if (i < 0) return;
    const L = SENT[i], prev = SENT[i - 1], pc = seg(t, L.t0, L.t1);
    if (pc >= 1) { paintSentence(L); return; }
    const hw = (W / 2) * eio(pc);                                       // the symmetric split from the axis across the whole card
    if (prev) { g.save(); g.beginPath(); g.rect(0, BLOCK[1], CX - hw, BLOCK[3]); g.rect(CX + hw, BLOCK[1], W - CX - hw, BLOCK[3]); g.clip(); paintSentence(prev); g.restore(); }
    g.save(); g.beginPath(); g.rect(CX - hw, BLOCK[1], 2 * hw, BLOCK[3]); g.clip(); panel(BLOCK, { orn: false }); paintSentence(L); g.restore();
    for (const s of [-1, 1]) gline(g, [[CX + s * hw, BLOCK[1] + 6], [CX + s * hw, BLOCK[1] + BLOCK[3] - 6]], { w: 2.4, double: 4, glow: .8, alpha: 1 - D.ss(pc) * .5 });
  }
  // the end: the house dims ahead of two lacquer leaves sliding shut from the frame's edges (nothing bright closes last);
  // from B.fade[1] the frame is one flat dark ground (logo space)
  function drawFade(t) {
    const pf = seg(t, ...B.fade); if (pf <= 0) return;
    const e = eio(pf), dimK = eio(clamp(pf / .6));
    g.fillStyle = `rgba(7,6,5,${.94 * dimK})`; g.fillRect(0, 0, W, H);
    const hw = (W / 2) * e;
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? 0 : W - hw, gr = g.createLinearGradient(x0, 0, x0 + hw, 0);
      gr.addColorStop(0, '#0b0907'); gr.addColorStop(1, '#090706'); g.fillStyle = gr; g.fillRect(x0, 0, hw, H);
      const ex = s < 0 ? hw : W - hw;
      gline(g, [[ex, 0], [ex, H]], { w: 1.4, color: '#5a4320', alpha: .7 * (1 - e) });
    }
  }

  // ---------------- render ----------------
  function render(t) {
    t = clamp(t, 0, DUR);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    house(t, cam(t));
    D.vignette(g, W, H, .3);
    { const y = BLOCK[1] + BLOCK[3]; g.fillStyle = '#090706'; g.fillRect(0, y, W, H - y); }   // G4: the foot (under Instagram's caption, y > 1680) stays calm
    g.fillStyle = '#090706'; g.fillRect(0, BLOCK[1], BLOCK[0], BLOCK[3]); g.fillRect(BLOCK[0] + BLOCK[2], BLOCK[1], W - BLOCK[0] - BLOCK[2], BLOCK[3]);   // the block's margins stay lacquer
    drawBands(t);
    drawFade(t);
    if (t >= B.logo[0]) drawEndLogo(g, seg(t, ...B.logo), pos(t) - pos(B.logo[0]));   // over the finished fade: the film's own dark ground
  }

  // ---------------- texts (readcheck / textcheck) ----------------
  // The narration: one item per sentence (its whole text, the box of its rows), from its print to its end.
  // The carved title and QUEEN · 1975: timed while their texts.json span runs; otherwise reported as passing, and only while wholly
  // visible (inside the frame, not under the block). Nothing is reported once the fade has started. The künye: its box inside the block.
  const LOGOBOX = logoBoxes(g);
  function texts(t) {
    const out = [], add = (id, text, b, pass) => out.push({ id, text, x0: b[0], y0: b[1], x1: b[2], y1: b[3], ...(pass ? { pass: true } : {}) });
    const on = (id) => { const [a, b] = span(id); return t >= a && t < b; };
    if (t >= B.logo[0]) { for (const q of LOGOBOX) add(q.id, q.text, q.box, true); return out; }   // the end card: brand, not timed
    if (t >= B.fade[0]) return out;
    if (opts.sig !== false && on('sig')) add('sig', SIG.text, SIG.box);
    const c = cam(t), TB = TH.titleBoxes(), sub = LAY.sub || { artist: [0, 0, 0, 0], year: [0, 0, 0, 0] };
    const box = (b) => { const a = toScr(c, b[0], b[1]), z = toScr(c, b[2], b[3]); return [a[0], a[1], z[0], z[1]]; };
    const inFrame = (b) => b[0] >= 0 && b[2] <= W && b[3] <= BLOCK[1] && b[1] >= 0;
    const hidden = t >= B.open[1] && t < B.out[0];                      // inside the stage: the house front is out of frame
    for (const [k, b0] of [['title1', TB.title1], ['title2', TB.title2], ['artist', sub.artist], ['year', sub.year]]) {
      if (hidden) break;
      const b = box(b0), id = on(k) ? k : on(k + '_b') ? k + '_b' : null;
      if (id) add(id, tx(id), b); else if (inFrame(b)) add(k + '_pass', tx(k), b, true);
    }
    for (const L of SENT) if (t >= L.t0 && t < L.end) add(L.id, L.text, L.box);
    return out;
  }

  // ---------------- events (beatcheck): every move's start and end, from the same table ----------------
  const EV = [], ev = (t, type) => { if (t <= DUR + 1e-6) EV.push({ t: +t.toFixed(6), type }); };
  const pair = (q, type) => { ev(q[0], type); ev(q[1], type + '_end'); };
  for (const k of ['spot1', 'arrive', 'opera', 'rock', 'calm', 'micOn', 'pianoOn', 'flare', 'chase5', 'micFlare', 'footOff']) ev(B[k], k);
  for (const [k, type] of [['sheen1', 'sheen'], ['shadow', 'shadow'], ['split', 'shadow'], ['turnAway', 'shadow'], ['shadowOut', 'shadow'], ['back', 'needle'],
    ['ribbon', 'ribbon'], ['ribbonIn', 'ribbon'], ['open', 'curtain'], ['step', 'step'], ['mouth', 'pose'], ['confess', 'pose'], ['narrow', 'light'], ['reach', 'pose'], ['fold', 'fan'], ['turn', 'pose'], ['momReach', 'pose'],
    ['scalesIn', 'scales'], ['fists', 'pose'], ['down', 'pose'], ['level', 'scales'], ['lift', 'scales'], ['sink', 'choir'], ['gong', 'gong'], ['cut', 'light'], ['lid', 'piano'],
    ['ghost', 'shadow'], ['lookUp', 'pose'], ['ghostReach', 'pose'], ['out', 'cam'], ['close', 'curtain'], ['seamDie', 'light'], ['fade', 'fade'], ['logo', 'logo']]) pair(B[k], type);
  for (const t0 of B.chase) ev(halfAfter(t0), 'bulb');
  for (const [t0] of NEEDLE) { ev(t0, 'needle'); ev(halfAfter(t0), 'needle_end'); }
  for (const t0 of B.foot) ev(t0, 'footlight');
  for (const s of B.walk) pair(s, 'step');
  for (const r of B.rows) pair(r, 'choir');
  for (const q of B.tips) pair(q.t, 'scales');
  for (const q of B.bolts) pair(q.t, 'bolt');
  for (const t0 of B.off) ev(t0, 'bulb_off');
  for (const keys of [CAM, SCAM]) for (const k of keys) if (k[0] > 0 && k[0] <= END) ev(k[0], 'cam');
  for (const L of SENT) { ev(L.t0, 'caption'); ev(L.end, 'caption_out'); }
  for (const tb of TL.beats) if (tb < B.fade[0] - 1e-6) ev(tb, 'pulse');
  EV.sort((a, b) => a.t - b.t);

  return { render, texts, DUR, EV, SENT, SIZE, WIDEST, KUNYE };
}
