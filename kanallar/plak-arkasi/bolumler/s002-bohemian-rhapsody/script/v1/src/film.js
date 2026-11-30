// film.js · "Bohemian Rhapsody" (Şarkıların Hikâyeleri No. 002, art-deco): schedule, camera, the fixed narration block, TEXTS, EV.
// Every time is read from timeline.json as (bar, beat) through TL.at; decays and drifts are in beats (pos). The only seconds left are
// the style's bulb-ignition curve in theatre.js bulbLevel() (1.6× flash settling in ~0.18 s, STYLE.md §5) — a property of a filament, not of the music.
// Every on-screen string comes from script/narration.json, script/texts.json or script/series.json.
// The picture: one opera house. Screens 1–2 the closed front (the intro poster, its crown dial = six sections of the song);
// 7.1 the curtain splits on the seam and the camera passes through it into the stage, whose back wall is the dial again as a
// giant six-panel fan (it lights section by section as the story moves); 17.1 the camera pulls back out, the curtain closes,
// the lights go out in reverse, two lacquer leaves shut over the house; the last bar's tail is an empty dark ground (logo).
import { makeTL } from './timeline.js';
import * as D from './deco.js';
import * as TH from './theatre.js';
import * as ST from './stage.js';
const { clamp, lerp, mix, gline, goldGrad, toPath } = D;

export function makeFilm(canvas, data, opts = {}) {
  const g = canvas.getContext('2d');
  const TL = makeTL(data.timeline), at = TL.at, pos = TL.pos, DUR = TL.dur, W = 1080, H = 1920, CX = 540;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const eio = D.eio, eo = D.eo;
  const hb = (bar, beat) => [at(bar, beat), at(bar, beat + .5)];                 // a half-beat move starting on (bar, beat)
  const pulse = (p) => { const f = p - Math.floor(p); return f < .12 ? f / .12 : Math.pow(1 - (f - .12) / .88, 2.4); };
  const settle = (m) => { if (m <= 0) return 0; if (m >= 1) return 1; if (m < .72) return eio(m / .72) * 1.045; return 1.045 - .045 * D.ss((m - .72) / .28); };   // machinery: firm ease, small overshoot, settle
  const X = Object.fromEntries(data.texts.texts.map(q => [q.id, q])), tx = id => X[id].text;
  const span = id => [X[id].from ? at(...X[id].from) : -1, at(...X[id].to)];

  // ---------------- schedule: one table of bars and beats ----------------
  // A picture event on the downbeat of every screen's third bar: 3.1 the shadow splits in two · 6.1 the footlight count runs ·
  // 9.1 he walks out of the light · 12.1 the gong (acceptance) · 15.1 the spot flares, 15.2 (piano + bass enter) the shadow appears.
  const B = {
    sheen1: [at(1, 2), at(1, 3)], creep: [at(7, 3), at(9, 1)], uncreep: [at(10, 1), at(10, 2)],
    spot1: at(2, 1), shadow: [at(2, 4), at(3, 1)], split: hb(3, 1), shadowOut: hb(4, 1),
    push: [at(4, 1), at(4, 2)], sheenSub: [at(4, 1.5), at(4, 2.5)], sheenTitle: [at(4, 2), at(4, 3)],
    chase: [[5, 1], [5, 1.5], [5, 2], [5, 2.5], [5, 3]].map(([b, q]) => at(b, q)), back: hb(5, 3.5), pull: [at(5, 3.5), at(5, 4.5)],
    foot: [[5, 4.5], [6, 1], [6, 1.5], [6, 2], [6, 2.5], [6, 3], [6, 3.5], [6, 4], [6, 4.5]].map(([b, q]) => at(b, q)),
    open: [at(7, 1), at(7, 2)], dolly: [at(7, 1), at(7, 3)],
    mouth: hb(8, 1), turn: [at(8, 3), at(8, 4)], steps: [hb(9, 1), hb(9, 2), hb(9, 3)], reach: [at(9, 1), at(9, 2)],
    opera: at(10, 1), rows: [hb(10, 1), hb(10, 2), hb(10, 3)], scalesIn: [at(10, 1), at(10, 2)],
    tips: [[10, 2, 1], [10, 3, -1], [10, 4, 1], [11, 1, -1], [11, 2, 1]].map(([b, q, s]) => ({ t: hb(b, q), s })),
    rock: at(11, 3), fists: hb(11, 3), bolts: [[11, 3, -1], [11, 3.5, 1], [11, 4, -1], [11, 4.5, 1]].map(([b, q, s]) => ({ t: hb(b, q), s })),
    calm: at(12, 1), down: [at(12, 1), at(12, 2)], level: [at(12, 1), at(12, 2)], lift: [at(12, 2), at(12, 4)], sink: [at(12, 1), at(12, 3)], gong: [at(12, 1), at(12, 3)],
    cut: hb(13, 1), micOn: at(13, 1.5), pullS5: [at(13, 1), at(14, 1)], flare: at(15, 1), ghost: [at(15, 2), at(15, 3)], lookUp: [at(16, 1), at(16, 2)],
    out: [at(17, 1), at(17, 3)], close: [at(17, 2), at(17, 3)],
    off: [[17, 3], [17, 3.5], [17, 4], [17, 4.5], [18, 1], [18, 1.5]].map(([b, q]) => at(b, q)),   // crown bulbs 6 → 1
    footOff: at(18, 1), seamDie: hb(18, 1.5),
    fade: [at(...data.narration.fade.from), at(...data.narration.fade.to)],
  };
  if (!(B.fade[0] > B.off[5] && B.fade[1] > B.fade[0] && B.fade[1] <= DUR + 1e-6)) throw new Error('narration.json fade: must start after the last bulb goes out and end inside the film');
  // the six sections light as the story reaches them: intro (lit from the first frame), ballad 7.2, solo 10.1, opera 10.1.5, hard rock 11.3, outro 12.1
  const IGN = [-10, at(7, 2), at(10, 1), at(10, 1.5), at(11, 3), at(12, 1)];
  // the needle: (time, section) moves, each a half-beat mechanical step. 5.1–5.3: it runs the whole song once (Mercury wrote all six), 5.3.5 back to one.
  const NEEDLE = [...B.chase.map((t, i) => [t, i + 1]), [B.back[0], 0], [at(7, 1), 1], [at(10, 1), 2], [at(10, 1.5), 3], [at(11, 3), 4], [at(12, 1), 5]];

  // ---------------- states ----------------
  const halfAfter = (t0) => at(1, 1 + pos(t0) + .5);
  const beatsAfter = (t0, n) => at(1, 1 + pos(t0) + n);           // n beats after t0, on the map (decays are written in beats, not seconds)
  function needle(t) { let n = 0; for (const [t0, k] of NEEDLE) { if (t < t0) break; n = lerp(n, k, settle(seg(t, t0, halfAfter(t0)))); } return n; }
  function lit(t, crown) {
    const L = IGN.map((t0, i) => TH.bulbLevel(t - t0));
    if (crown) {   // the chase of screen 2: each bulb ignites as the needle reaches it, all drop out together on 5.4 (relay)
      for (let i = 1; i < 6; i++) if (t >= halfAfter(B.chase[i - 1]) && t < B.back[1]) L[i] = Math.max(L[i], TH.bulbLevel(t - halfAfter(B.chase[i - 1])));
      for (let i = 0; i < 6; i++) { const k = 5 - i, toff = B.off[i]; if (t >= toff) L[k] *= 1 - seg(t, toff, beatsAfter(toff, .2)); }
    }
    return L;
  }
  const RAYS = (t) => .012 * pos(t);   // the sunburst rays turn very slowly, 0.012 rad per beat (the house is alive between the events); wrapped in the drawing code
  const beatGlow = (t) => t < B.dolly[0] ? .12 * pulse(pos(t)) : 0;
  const footLit = (t) => B.foot.map(t0 => TH.bulbLevel(t - t0) * (1 - seg(t, B.footOff, beatsAfter(B.footOff, .2))));

  // ---------------- camera: a zoom about a point on the axis (the axis never drifts) ----------------
  // S_IN: the push through the opening; F_IN: its fixed point (the opening's top edge lands just above the frame, its floor under the block;
  // the valance hangs into the top of the frame above the header). S5: the slow pull of screen 5 (the entablature stays out of frame).
  const S_IN = 4.3, F_IN = (-10 - TH.OPEN.y0 * S_IN) / (1 - S_IN), S5 = 3.9;
  function cam(t) {
    if (t < B.push[0]) return { s: 1, f: 0 };
    if (t < B.dolly[0]) { const k = eio(seg(t, ...B.push)) - eio(seg(t, ...B.pull)); return { s: 1 + .04 * k, f: TH.HUB.y }; }
    let ls;
    if (t < B.pullS5[0]) ls = Math.log(S_IN) * settle(seg(t, ...B.dolly)) + Math.log(1 + .04 * (D.ss(seg(t, ...B.creep)) - eio(seg(t, ...B.uncreep))));   // screen 3: a slow creep toward them
    else if (t < B.out[0]) ls = lerp(Math.log(S_IN), Math.log(S5), D.ss(seg(t, ...B.pullS5)));
    else ls = Math.log(S5) * (1 - eio(seg(t, ...B.out)));
    return { s: Math.exp(ls), f: F_IN };
  }
  const setCam = (c) => g.setTransform(c.s, 0, 0, c.s, CX * (1 - c.s), c.f * (1 - c.s));
  const toScr = (c, x, y) => [CX + (x - CX) * c.s, c.f + (y - c.f) * c.s];

  // ---------------- the stage (behind the curtain) ----------------
  const MAN_H = 560, MOM_H = 500;
  function stage(t) {
    const p = pos(t), L = lit(t, false);
    let dim = 0;
    if (t >= B.cut[0] && t < B.micOn) dim = .72 * eio(seg(t, ...B.cut));
    const chase = t >= B.ghost[1] ? Math.floor(2 * p) % 6 : -1;   // screen 5: once the shadow stands, a slow relay chase runs round the fan (one panel per half beat)
    ST.backWall(g, L, { rot: RAYS(t), chase });
    ST.floor(g);
    if (t < B.opera) {                                  // screen 3: the confession
      const sx = 600, steps = B.steps.reduce((a, s) => a + settle(seg(t, ...s)), 0), mx = sx + 82 * steps;
      const turn = eio(seg(t, ...B.turn)), stride = steps > 0 && steps < 3 ? (Math.floor(steps) % 2 ? -1 : 1) * Math.sin(Math.PI * (steps % 1)) : 0;
      ST.spot(g, 300, .45, { w: 130, warm: 1, y: ST.STAND - 22 });
      ST.spot(g, sx, 1 + .08 * pulse(p));
      ST.mother(g, 300, ST.STAND - 20, MOM_H, { mouth: eio(seg(t, ...B.mouth)), reach: eio(seg(t, ...B.reach)) });
      const litK = clamp(1 - (mx - sx) / 260);
      ST.man(g, mx, ST.STAND, MAN_H, { bow: lerp(.35, .8, turn), turn: .9 * turn, armL: [lerp(.32, .1, turn), lerp(-1.05, .2, turn)], armR: [lerp(.32, .1, turn), lerp(-1.05, .2, turn)], stride }, { lit: lerp(.35, 1, litK), dark: .6 * (1 - litK) });   // he walks out of the light
    } else if (t < B.micOn) {                           // screen 4: the opera, the rebellion, the calm
      const sink = eio(seg(t, ...B.sink)), mouth = .55 + .45 * pulse(p * 2);
      ST.choir(g, B.rows.map((r, i) => ({ rise: eo(seg(t, ...r)) * (1 - sink), sway: swayAt(t) * (i % 2 ? -1 : 1), mouth: t < B.calm ? mouth : mouth * (1 - sink) })));
      ST.spot(g, 540, 1 + .1 * pulse(p) + (t >= B.rock && t < B.calm ? .25 * pulse(p * 2) : 0));
      ST.scales(g, { tilt: tiltAt(t) * (1 - eio(seg(t, ...B.level))), drop: eio(seg(t, ...B.scalesIn)) * (1 - eio(seg(t, ...B.lift))) });
      for (const b of B.bolts) { const k = t >= b.t[0] ? TH.bulbLevel(t - b.t[0]) * (1 - seg(t, beatsAfter(b.t[0], .15), beatsAfter(b.t[0], .6))) : 0; ST.bolt(g, b.s < 0 ? 250 : 830, 150, 960, b.s, k); }
      const up = eio(seg(t, ...B.fists)), down = eio(seg(t, ...B.down)), a = up * (1 - down);
      ST.man(g, 540, ST.STAND, MAN_H, { bow: lerp(.15, 0, a) + .85 * down, armL: [lerp(1.0, 2.75, a) * (1 - down) + .08 * down, lerp(.25, .5, a) * (1 - down) + .05 * down], armR: [lerp(1.0, 2.75, a) * (1 - down) + .08 * down, lerp(.25, .5, a) * (1 - down) + .05 * down] });
      ST.rings(g, 540, ST.STAND - MAN_H * .6, seg(t, ...B.gong));
    } else {                                            // screen 5–6: the empty stage, the microphone, the author's shadow
      const ghost = eio(seg(t, ...B.ghost));
      if (ghost > 0) { g.save(); g.beginPath(); g.rect(-200, -200, 1480, ST.FLOOR_Y + 200); g.clip(); g.globalAlpha = .82 * ghost; g.filter = 'blur(3px)';   // a cast shadow: soft-edged
        ST.man(g, 540, ST.FLOOR_Y, 520, { bow: lerp(.8, .1, eio(seg(t, ...B.lookUp))), armL: [.1, .05], armR: [.1, .05] }, { shadow: '#0a0605' }); g.restore(); }
      const flare = TH.bulbLevel(t - B.flare);
      ST.spot(g, 540, TH.bulbLevel(t - B.micOn) * (t >= B.flare ? Math.max(1, flare) : 1) + .06 * pulse(p));
      ST.mic(g, 540, ST.STAND);
    }
    if (t >= B.opera && t < beatsAfter(B.opera, .5)) { const k = TH.bulbLevel(t - B.opera) * (1 - seg(t, beatsAfter(B.opera, .06), beatsAfter(B.opera, .5))); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,232,186,${.55 * Math.min(k, 1.2)})`; g.fillRect(-200, -200, 1480, 1800); g.restore(); }   // 10.1: the stage flashes (the opera begins)
    if (dim > 0) { g.fillStyle = `rgba(6,5,4,${dim})`; g.fillRect(-200, -200, 1480, 1800); }
  }
  function tiltAt(t) { let a = 0; for (const q of B.tips) a = lerp(a, .2 * q.s, settle(seg(t, ...q.t))); for (const [i, b] of B.bolts.entries()) a = lerp(a, .26 * b.s, settle(seg(t, ...b.t))); return a; }
  function swayAt(t) { return tiltAt(t) / .2; }

  // ---------------- the house (world) ----------------
  const LAY = { sub: null };
  function house(t, c) {
    const p = pos(t);
    const open = eio(seg(t, ...B.open)) * (1 - eio(seg(t, ...B.close)));
    const inside = c.s > 1.001 || open > 0;
    setCam(c);
    TH.background(g, 1, RAYS(t));
    if (inside) {                                       // the stage, seen through the opening
      g.save(); g.beginPath(); g.rect(TH.OPEN.x0, TH.OPEN.y0, TH.OPEN.x1 - TH.OPEN.x0, TH.OPEN.y1 - TH.OPEN.y0); g.clip();
      setStageT(c); stage(t); g.restore(); setCam(c);
    }
    // the closed curtain: house light, the follow spot (2.1), the shadow behind it (2.4) that splits in two (3.1)
    const shA = eio(seg(t, ...B.shadow)) * (1 - eio(seg(t, ...B.shadowOut))), sp = eio(seg(t, ...B.split));
    const seamK = (t < B.open[0] ? .75 + .25 * pulse(p) : .8) * (1 - eio(seg(t, ...B.seamDie)));
    const houseUp = 1 - .65 * seg(t, B.footOff, B.seamDie[1]);
    TH.curtain(g, {
      open, up: houseUp, seam: seamK, sway: 1.4 * pos(t),
      spot: t >= B.spot1 && t < B.open[0] ? { a: TH.bulbLevel(t - B.spot1) * (1 - eio(seg(t, ...B.shadowOut))), r: 200 } : null,
      shadows: shA > 0 ? [{ x: CX - 38 * sp, a: shA }, { x: CX + 38 * sp, a: shA * sp, flip: 1 }] : [],
      shadowFig: (gg, s) => ST.man(gg, s.x, TH.OPEN.y1 - 40, 205, { bow: .3, turn: s.flip ? -.25 : (sp > 0 ? .25 : 0), armL: [.15, .1], armR: [.15, .1] }, { shadow: 'rgba(14,0,3,1)' }),
    });
    TH.proscenium(g);
    TH.pelmet(g);
    const fl = footLit(t), up = clamp(2 - c.s);
    TH.footlights(g, fl.map(v => v * up));   // the footlights fade out as the camera passes them (no pop)
    TH.entablature(g);
    const sh = [B.sheen1, B.sheenTitle].find(q => t >= q[0] && t < q[1]);
    TH.title(g, sh ? eio(seg(t, ...sh)) : null);
    LAY.sub = TH.subline(g, t >= B.sheenSub[0] && t < B.sheenSub[1] ? eio(seg(t, ...B.sheenSub)) : null);
    { const L = lit(t, true); L[0] += beatGlow(t); TH.dial(g, { lit: L, needle: needle(t) }); }
    TH.calmFoot(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // stage coordinates = screen pixels at the full push: stage → world is the inverse of cam(S_IN), then the current camera
  function setStageT(c) { const k = c.s / S_IN; g.setTransform(k, 0, 0, k, CX * (1 - k), c.f * (1 - c.s) + c.s * F_IN * (1 - 1 / S_IN)); }

  // ---------------- the series header and the fixed narration block (screen space) ----------------
  // The block: one lacquer panel x 40–1040, y 1236–1516 with a notched double gold keyline (the style's subtitle card, made fixed).
  // Sentence 1 in the upper half (ivory), sentence 2 in the lower half (pale gold); both stay to the screen's end.
  // A row opens from the centre axis outward (the style's symmetric unfolding), with a gold tick at each moving edge.
  // On a screen change one symmetric split crosses the whole block: inside the opening the fresh panel and the new sentence 1,
  // outside it the old screen. Hard rule (the film refuses to start otherwise): both sentences end where the next screen starts;
  // the last screen ends where the fade starts.
  const SER = data.series.header, SIG = { text: tx('sig'), size: SER.size, y: SER.y };
  const HEAD = [40, SER.y - 29, 1000, 58];
  const BLOCK = [40, 1236, 1000, 280], ZONE = { s1: [40, 1236, 1000, 136], s2: [40, 1372, 1000, 144] };
  const PAD = { s1: 18, s2: 16 }, TEXT_Y1 = 1500, CAP_W = 800;
  const INK = { s1: TH.P.ivory, s2: '#ecd08a', close: TH.P.ivory, key: '#f3d98b' };
  const fontOf = (k, size) => { TH.setFont(g, size, k === 'close' ? 700 : 600, '"Archivo"', 'condensed'); g.letterSpacing = k === 'close' ? '1px' : '-0.6px'; };
  { g.save(); TH.setFont(g, SIG.size, 600, '"Archivo"', 'semi-expanded'); g.letterSpacing = '5px'; SIG.w = g.measureText(SIG.text).width - 5; g.restore(); }
  const same = (a, b) => Math.abs(a - b) < 1e-6;
  const CARDS = [];
  for (const n of data.narration.lines) {
    if (n.slot !== 's1' && n.slot !== 's2') throw new Error(`narration.json ${n.id}: slot must be "s1" or "s2"`);
    if (!['cumle1', 'cumle2', 'kapanis'].includes(n.role)) throw new Error(`narration.json ${n.id}: role must be cumle1 | cumle2 | kapanis`);
    if (n.rows.length > 2) throw new Error(`narration.json ${n.id}: a sentence is at most two rows`);
    let c = CARDS.find(q => q.card === n.card); if (!c) CARDS.push(c = { card: n.card, s1: null, s2: null });
    const L = { id: n.id, slot: n.slot, kind: n.role === 'kapanis' ? 'close' : n.slot, t0: at(n.bar, n.beat), end: at(n.bar, n.beat + n.bars_hold * 4) };
    L.rows = n.rows.map((r, j) => ({ id: `${n.id}.${j + 1}`, text: r.text, key: r.key, t0: at(r.bar, r.beat), t1: at(r.bar, r.beat + .5), end: L.end }));
    if (c[n.slot]) throw new Error(`narration.json: screen ${n.card} has two ${n.slot} lines`); c[n.slot] = L;
  }
  CARDS.sort((a, b) => a.card - b.card);
  const lead = (size) => Math.round(size * 1.13);
  const rowW = (k, size, text) => { fontOf(k, size); return g.measureText(text).width; };
  g.save();
  let SIZE = 0;
  for (let size = 56; size >= 50 && !SIZE; size--) {
    const wide = CARDS.some(c => ['s1', 's2'].some(k => c[k] && c[k].kind !== 'close' && c[k].rows.some(r => rowW(k, size, r.text) > CAP_W)));
    const low = ZONE.s2[1] + PAD.s2 + size * .74 + lead(size) + size * .22 > TEXT_Y1;
    if (!wide && !low) SIZE = size;
  }
  const WIDEST = Math.max(...CARDS.flatMap(c => ['s1', 's2'].flatMap(k => c[k] && c[k].kind !== 'close' ? c[k].rows.map(r => rowW(k, 50, r.text)) : [])));
  if (!SIZE) throw new Error(`narration.json: a row does not fit ${CAP_W} px at 50 px (widest ${WIDEST.toFixed(0)} px). The text is not changed here.`);
  const place = (L, zone, size, two) => {
    L.size = size; fontOf(L.kind, size);
    L.rows.forEach((r, j) => {
      r.w = g.measureText(r.text).width; r.x = CX - r.w / 2;
      if (r.key) { const q = r.text.indexOf(r.key); r.pre = r.text.slice(0, q); r.post = r.text.slice(q + r.key.length); r.wPre = g.measureText(r.pre).width; r.wKey = g.measureText(r.key).width; }
      r.y = two ? zone[1] + PAD[L.slot] + size * .74 + j * lead(size) : zone[1] + zone[3] / 2 + size * .35;
      r.box = [r.x, r.y - size * .74, r.x + r.w, r.y + size * .22];
    });
  };
  CARDS.forEach((c, i) => {
    if (!c.s1) throw new Error(`narration.json: screen ${c.card} has no s1 line`);
    c.t0 = c.s1.t0; c.in = [c.t0, halfAfter(c.t0)]; c.end = i + 1 < CARDS.length ? CARDS[i + 1].s1.t0 : B.fade[0];
    c.lines = [c.s1, c.s2].filter(Boolean); c.rows = c.lines.flatMap(L => L.rows);
    for (const L of c.lines) if (!same(L.end, c.end)) throw new Error(`narration.json ${L.id}: ends at ${L.end.toFixed(3)}, but the split that replaces it (${i + 1 < CARDS.length ? 'the next screen' : 'the fade'}) is at ${c.end.toFixed(3)}`);
    if (c.s2 && !(c.s2.t0 >= c.s1.rows[c.s1.rows.length - 1].t1 - 1e-6)) throw new Error(`narration.json ${c.s2.id}: sentence 2 starts before sentence 1 is printed`);
    c.s1.ride = i > 0;
    if (c.s1.kind === 'close') {
      let size = 84; while (size > SIZE && rowW('close', size, c.s1.rows[0].text) > CAP_W) size -= 2;
      if (c.s1.rows.length !== 1) throw new Error(`narration.json ${c.s1.id}: the closing line is one row`);
      place(c.s1, BLOCK, size, false);
    } else { place(c.s1, ZONE.s1, SIZE, c.s1.rows.length > 1); if (c.s2) place(c.s2, ZONE.s2, SIZE, c.s2.rows.length > 1); }
    for (const L of c.lines) for (const r of L.rows) if (r.box[0] < 60 || r.box[2] > 940 || r.box[3] > TEXT_Y1) throw new Error(`${r.id}: outside the safe area`);
  });
  g.restore();
  const notch = (x0, y0, x1, y1, n) => [[x0 + n, y0], [x1 - n, y0], [x1 - n, y0 + n], [x1, y0 + n], [x1, y1 - n], [x1 - n, y1 - n], [x1 - n, y1], [x0 + n, y1], [x0 + n, y1 - n], [x0, y1 - n], [x0, y0 + n], [x0 + n, y0 + n]];
  function panel(box, { orn = true } = {}) {   // lacquer card: airbrushed from the upper left, double notched gold keyline
    const [x, y, w, h] = box, gr = g.createLinearGradient(x, y, x + w * .4, y + h);
    gr.addColorStop(0, '#16110c'); gr.addColorStop(.5, '#0a0806'); gr.addColorStop(1, '#070605');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    gline(g, notch(x + 8, y + 8, x + w - 8, y + h - 8, 12), { w: 2, closed: true, double: 4, bb: [x, y, x + w, y + h], sheen: .4 });
    if (orn) D.drawShape(g, [[CX, y - 1], [CX + 9, y + 8], [CX, y + 17], [CX - 9, y + 8]], { lw: 1.2 });
  }
  function paintRow(r, k, size) {
    fontOf(k, size); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(0,0,0,.55)';
    if (!r.key) { g.fillText(r.text, r.x + 2, r.y + 3); g.fillStyle = INK[k]; g.fillText(r.text, r.x, r.y); return; }
    g.fillText(r.text, r.x + 2, r.y + 3);
    g.fillStyle = INK[k]; g.fillText(r.pre, r.x, r.y); g.fillText(r.post, r.x + r.wPre + r.wKey, r.y);
    g.fillStyle = INK.key; g.fillText(r.key, r.x + r.wPre, r.y);
  }
  // one row at time t: it opens from the axis over its half beat (gold ticks ride the two edges)
  function drawRows(c, t) {
    for (const L of c.lines) L.rows.forEach((r, j) => {
      if (t < r.t0) return;
      const pr = (j === 0 && L.ride) ? 1 : seg(t, r.t0, r.t1);
      if (pr >= 1) { paintRow(r, L.kind, L.size); return; }
      const hw = (r.w / 2 + 24) * eio(pr), y0 = r.box[1] - 10, h = r.box[3] - r.box[1] + 20;
      g.save(); g.beginPath(); g.rect(CX - hw, y0, 2 * hw, h); g.clip(); paintRow(r, L.kind, L.size); g.restore();
      for (const s of [-1, 1]) gline(g, [[CX + s * hw, y0 + 4], [CX + s * hw, y0 + h - 4]], { w: 2, glow: .6, alpha: 1 - D.ss(pr) * .6 });
    });
  }
  function drawBands(t) {
    if (opts.sig !== false) {
      if (SER.band) {
        const [x, y, w, h] = HEAD; g.fillStyle = '#0a0806'; g.fillRect(x, y, w, h);
        gline(g, [[x, y], [x + w, y]], { w: 1.6, double: 3, bb: [x, y - 4, x + w, y + 4] }); gline(g, [[x, y + h], [x + w, y + h]], { w: 1.6, double: 3, bb: [x, y + h - 4, x + w, y + h + 4] });
      }
      TH.setFont(g, SIG.size, 600, '"Archivo"', 'semi-expanded'); g.letterSpacing = '5px'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillText(SIG.text, CX - SIG.w / 2 + 1.5, SIG.y + 2);
      g.fillStyle = goldGrad(g, CX - SIG.w / 2, SIG.y - 20, CX + SIG.w / 2, SIG.y + 10, { sheen: .5 }); g.fillText(SIG.text, CX - SIG.w / 2, SIG.y);
      g.letterSpacing = '0px';
    }
    panel(BLOCK);
    const ci = CARDS.findLastIndex(c => t >= c.t0);
    if (ci < 0) return;
    const c = CARDS[ci], prev = CARDS[ci - 1], pc = seg(t, ...c.in);
    if (prev && pc < 1) {                               // the screen change: a symmetric split from the axis across the whole block
      const hw = (W / 2) * eio(pc);
      g.save(); g.beginPath(); g.rect(0, BLOCK[1], CX - hw, BLOCK[3]); g.rect(CX + hw, BLOCK[1], W - CX - hw, BLOCK[3]); g.clip(); drawRows(prev, Infinity); g.restore();
      g.save(); g.beginPath(); g.rect(CX - hw, BLOCK[1], 2 * hw, BLOCK[3]); g.clip(); panel(BLOCK, { orn: false }); drawRows(c, t); g.restore();
      for (const s of [-1, 1]) gline(g, [[CX + s * hw, BLOCK[1] + 6], [CX + s * hw, BLOCK[1] + BLOCK[3] - 6]], { w: 2.4, double: 4, glow: .8, alpha: 1 - D.ss(pc) * .5 });
    } else drawRows(c, t);
    g.letterSpacing = '0px';
  }
  // the end: two lacquer leaves slide shut from the frame's edges over the darkened house (the style's "leaves sliding shut"),
  // the house light goes down under them; from B.fade[1] the frame is one flat dark ground (logo space)
  function drawFade(t) {
    const pf = seg(t, ...B.fade); if (pf <= 0) return;
    const e = eio(pf), dimK = eio(clamp(pf / .6));   // the house goes dark ahead of the leaves: nothing bright is left in the closing seam
    g.fillStyle = `rgba(7,6,5,${.94 * dimK})`; g.fillRect(0, 0, W, H);
    const hw = (W / 2) * e;
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? 0 : W - hw, gr = g.createLinearGradient(x0, 0, x0 + hw, 0);
      gr.addColorStop(0, '#0b0907'); gr.addColorStop(1, '#090706'); g.fillStyle = gr; g.fillRect(x0, 0, hw, H);
      const ex = s < 0 ? hw : W - hw;   // the leading edge: a dark-gold hairline that dims as the leaves meet (nothing bright closes last)
      gline(g, [[ex, 0], [ex, H]], { w: 1.4, color: '#5a4320', alpha: .7 * (1 - e) });
    }
  }

  // ---------------- render ----------------
  function render(t) {
    t = clamp(t, 0, DUR);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const c = cam(t);
    house(t, c);
    D.vignette(g, W, H, .3);
    { const gr = g.createLinearGradient(0, 1516, 0, 1640); gr.addColorStop(0, 'rgba(9,7,6,.88)'); gr.addColorStop(1, 'rgba(9,7,6,1)'); g.fillStyle = gr; g.fillRect(0, 1516, W, H - 1516); }   // G4: the foot stays calm
    g.fillStyle = '#090706'; g.fillRect(0, BLOCK[1], BLOCK[0], BLOCK[3]); g.fillRect(BLOCK[0] + BLOCK[2], BLOCK[1], W - BLOCK[0] - BLOCK[2], BLOCK[3]);   // the block's margins stay lacquer (the apron's gold lines would poke out at the full push)
    drawBands(t);
    drawFade(t);
  }

  // ---------------- texts (readcheck / textcheck) ----------------
  function texts(t) {
    const out = [], add = (id, text, b, pass) => out.push({ id, text, x0: b[0], y0: b[1], x1: b[2], y1: b[3], ...(pass ? { pass: true } : {}) });
    const on = (id) => { const [a, b] = span(id); return t >= a && t < b; };
    if (t >= B.fade[0]) return out;
    if (opts.sig !== false && on('sig')) add('sig', SIG.text, [CX - SIG.w / 2, SIG.y - 15, CX + SIG.w / 2, SIG.y + 15]);
    // the carved title and QUEEN · 1975 follow the camera; while the camera travels (dolly in / out) they are reported as passing
    const c = cam(t), TB = TH.titleBoxes(), sub = LAY.sub || { artist: [0, 0, 0, 0], year: [0, 0, 0, 0] };
    const box = (b) => { const a = toScr(c, b[0], b[1]), z = toScr(c, b[2], b[3]); return [a[0], a[1], z[0], z[1]]; };
    // a passing title is reported only while it is wholly visible: inside the frame, not under the header band, not under the block
    const inFrame = (b) => b[0] >= 0 && b[2] <= W && b[3] <= BLOCK[1] && (b[3] <= HEAD[1] ? b[1] >= 0 : b[1] >= HEAD[1] + HEAD[3]);
    const items = [['title1', TB.title1], ['title2', TB.title2], ['artist', sub.artist], ['year', sub.year]];
    for (const [k, b0] of items) {
      const b = box(b0), id = on(k) ? k : on(k + '_b') ? k + '_b' : null;
      if (id) add(id, tx(id), b);
      else if ((t >= B.dolly[0] && t < B.dolly[1]) || (t >= B.out[0] && t < B.out[1])) { if (inFrame(b)) add(k + '_mv', tx(k), b, true); }
    }
    for (const cc of CARDS) for (const r of cc.rows) if (t >= r.t0 && t < r.end) add(r.id, r.text, r.box);
    return out;
  }

  // ---------------- events (beatcheck): every move's start and end, from the same table ----------------
  const EV = [], ev = (t, type) => { if (t <= DUR + 1e-6) EV.push({ t: +t.toFixed(6), type }); };
  const pair = (q, type) => { ev(q[0], type); ev(q[1], type + '_end'); };
  ev(B.spot1, 'light');
  for (const [k, type] of [['sheen1', 'sheen'], ['creep', 'cam'], ['uncreep', 'cam'], ['shadow', 'shadow'], ['split', 'shadow'], ['shadowOut', 'shadow'], ['push', 'cam'], ['pull', 'cam'], ['sheenSub', 'sheen'], ['sheenTitle', 'sheen'], ['back', 'needle'],
    ['open', 'curtain'], ['dolly', 'cam'], ['mouth', 'pose'], ['turn', 'pose'], ['reach', 'pose'], ['scalesIn', 'scales'], ['fists', 'pose'], ['down', 'pose'], ['level', 'scales'], ['lift', 'scales'], ['sink', 'choir'], ['gong', 'gong'],
    ['cut', 'light'], ['pullS5', 'cam'], ['ghost', 'shadow'], ['lookUp', 'pose'], ['out', 'cam'], ['close', 'curtain'], ['seamDie', 'light'], ['fade', 'fade']]) pair(B[k], type);
  for (const t0 of B.chase) { ev(t0, 'needle'); ev(halfAfter(t0), 'bulb'); }
  for (const [t0] of NEEDLE) { ev(t0, 'needle'); ev(halfAfter(t0), 'needle_end'); }
  for (const t0 of IGN.slice(1)) ev(t0, 'bulb');
  for (const t0 of B.foot) ev(t0, 'footlight');
  for (const s of B.steps) pair(s, 'step');
  for (const r of B.rows) pair(r, 'choir');
  for (const q of B.tips) pair(q.t, 'scales');
  for (const q of B.bolts) pair(q.t, 'bolt');
  ev(B.micOn, 'light'); ev(B.opera, 'flash'); ev(B.flare, 'light'); ev(B.footOff, 'light');
  for (const t0 of B.off) ev(t0, 'bulb_off');
  for (const cc of CARDS) { if (cc.s1.ride) pair(cc.in, 'split'); for (const r of cc.rows) pair([r.t0, r.t1], 'caption'); ev(cc.end, 'caption_out'); }
  for (const tb of TL.beats) if (tb < B.fade[0] - 1e-6) ev(tb, 'pulse');
  EV.sort((a, b) => a.t - b.t);

  return { render, texts, DUR, EV, CARDS, SIZE, WIDEST };
}
