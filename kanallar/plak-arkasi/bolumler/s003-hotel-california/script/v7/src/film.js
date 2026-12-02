// film.js · "Hotel California" (Şarkıların Hikâyeleri No. 003): schedule, cameras, captions, TEXTS, EV.
// Every time below is read from timeline.json as (bar, beat) through TL.at — no seconds are written in this file.
// Every on-screen string comes from script/narration.json or script/texts.json.
// v7: 18 bars; the narration sits in one fixed block at the foot (two sentences per screen); the film ends by going down to the dark ink (no loop).
import { makeTL } from './timeline.js';
import { makeTextures, paperSheet, ink, wipeRegion, wipeFront, squeegee, inkFinish, rectPath, clamp, lerp } from './silk.js';
import { W, H, PAPER, PAL, ART, VP, PLAQUE, CANDLE, INK_REG, buildHotel, drawHotel, measureType, typeBoxes, toScreen, setFont, paperFill, inverse, contrast } from './hotel.js';
import { drawCorridor, drawRunner, drawParty } from './interior.js';

export function makeFilm(canvas, data, opts = {}) {
  const ctx = canvas.getContext('2d');
  const TL = makeTL(data.timeline), at = TL.at, pos = TL.pos, posAt = TL.posAt, DUR = TL.dur;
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

  // ---------------- schedule (bars; 18 bars = the song's instrumental intro + the first vocal bars, narration v7: 6 screens) ----------------
  // One table of bars: poster 1–3 · road 4, bell 5–6 · door 7–9 · mirror + champagne 10–11, corridor / run 12 · the exit is the poster 13–16 ·
  // push 17 · then the print is the sheet, and the sheet goes down to the dark ink (narration.json "fade") and stays dark to the end.
  // A picture event on the downbeat of every screen's third bar: 3.1 the word slips again · 6.1 the camera steps in on the bell ·
  // 9.1 the candle flares · 12.1 the pull into the corridor · 15.1 he steps back (and 16.1 steps up to it again).
  const BAR = { far: 4, bell: 5, bellStep: 6, door: 7, flare: 9, room: 10, hall: 12, arrive: 13, back: 15, fwd: 16, push: 17, end: 18 };
  const B = {
    far: at(BAR.far, 1), bell: at(BAR.bell, 1), door: at(BAR.door, 1), room: at(BAR.room, 1), hall: at(BAR.hall, 1), run: at(BAR.hall, 3), push: at(BAR.push, 1), end: at(BAR.end, 1),
    bellIn: half(BAR.bell, 1), bellStep: half(BAR.bellStep, 1), doorIn: [at(BAR.door, 1), at(BAR.door, 2)], womanIn: half(BAR.door, 1), flare: [at(BAR.flare, 1), at(BAR.flare, 3)],
    plaque: [span('plaque2')[0], at(1, 1 + pos(span('plaque2')[0]) + .5)],
    refl: half(BAR.room, 2), pour: [half(BAR.room, 3), half(BAR.room + 1, 1), half(BAR.room + 1, 3)],
    arrive: [at(BAR.arrive, 1), at(BAR.arrive + 1, 1)], back: half(BAR.back, 1), fwd: half(BAR.fwd, 1),
    fade: [at(...data.narration.fade.from), at(...data.narration.fade.to)],
  };
  if (!(B.fade[0] >= B.end && B.fade[1] > B.fade[0] && B.fade[1] <= DUR + 1e-6)) throw new Error('narration.json fade: from must be after the push, to after from and inside the film');
  const SCENES = [
    { id: 'poster', t0: -1 },
    { id: 'road', t0: B.far, sweep: { dir: 'down', beads: [{ t0: 0, t1: 1, color: PAL.mid }] } },
    { id: 'room', t0: B.room, sweep: { dir: 'up', beads: [{ t0: 0, t1: 1, color: PAL.mid }] } },
    { id: 'hall', t0: B.hall, sweep: { dir: 'right', beads: [{ t0: 0, t1: .34, color: PAL.rose }, { t0: .34, t1: .68, color: PAL.peach }, { t0: .68, t1: 1, color: PAL.sun }] } },
    { id: 'run', t0: B.run, sweep: { dir: 'left', beads: [{ t0: 0, t1: .5, color: PAL.far }, { t0: .5, t1: 1, color: PAL.rose }] } },   // a re-ink: same corridor, the peach is gone
  ];
  for (const sc of SCENES) if (sc.sweep) sc.t1 = at(1, 1 + pos(sc.t0) + .5);

  // ---------------- layout: the picture lives between the series header and the narration block ----------------
  // v7: the block is fixed at y 1236–1516 on every screen (cover included). Every scene keeps its key object in y 330–1220.
  const BLOCK = [40, 1236, 1000, 280], BLOCK_TOP = BLOCK[1];

  // ---------------- cameras of the hotel world ----------------
  // the poster camera (v7): the hotel is printed smaller and higher so its base (world y 1400) sits just above the block; the title stays in screen space
  const CAM0 = { fx: 540, fy: 1400, cx: 540, cy: 1222, s: .82 };
  const PV = toScreen(CAM0, VP[0], VP[1]);                 // the poster's vanishing point (its sun, its door) in the print's own pixels
  const camFar = (s) => ({ fx: 540, fy: 1272, cx: 540, cy: 900, s });
  const CAM_BELL = { fx: 540, fy: 806, cx: 540, cy: 716, s: 2.6 };
  const CAM_DOOR = { fx: 540, fy: 833, cx: 540, cy: 362, s: 1.34 };       // the name board under the header, her feet on the band
  const mixCam = (a, b, e) => ({ fx: lerp(a.fx, b.fx, e), fy: lerp(a.fy, b.fy, e), cx: lerp(a.cx, b.cx, e), cy: lerp(a.cy, b.cy, e), s: Math.exp(lerp(Math.log(a.s), Math.log(b.s), e)) });
  const FAR0 = .13, FARK = 1.36, farS = (x) => FAR0 * Math.pow(FARK, stepper(x));
  function camRoad(t) {
    if (t < B.bell) return camFar(farS(pos(t) - posAt(4, 1)));
    const a = camFar(FAR0 * Math.pow(FARK, 4));
    if (t < B.door) { const c = mixCam(a, CAM_BELL, eo(seg(t, ...B.bellIn))); c.s *= 1 + .08 * eo(seg(t, ...B.bellStep)); return c; }   // 6.1: a step in on the bell
    const c = mixCam(CAM_BELL, CAM_DOOR, eio(seg(t, ...B.doorIn)));
    c.s *= 1 + .035 * seg(t, B.doorIn[1], B.room);
    return c;
  }
  const plaqueAt = (t) => t < B.plaque[0] ? {} : { text: tx('plaque2'), color: PAL.peach, p: seg(t, ...B.plaque) };   // the name board is printed when the camera lands on the bell

  // ---------------- scenes ----------------
  const ZH = [540, 730];                                   // the corridor's vanishing point on screen
  const K0 = 7.2, K1 = 2.6, K2 = 2.34;                     // the print at the corridor's end = the sheet ÷ K: far (the run) · reached · after two bars of standing in front of it
  let POSTER = null, POSTER_HI = null;                     // the opening print, cached (built before READY): the light at rest, and on the beat
  const endPrint = (t) => pulse(pos(t)) > .45 ? POSTER_HI : POSTER;
  const posterRect = (K) => [ZH[0] - ZH[0] / K, ZH[1] - ZH[1] / K, W / K, H / K];
  const RUN_Y = 1112, RUN_H = 280, D0 = (RUN_Y - posterRect(K2)[1]) * K2 - PV[1];   // his feet, in the end-print's own pixels below its vanishing point
  const pushX = (t) => { const x = seg(t, B.push, B.end); return lerp(x, eio(x), .5); };   // a steady pull with a soft start and landing
  // K of the end print over the whole run scene: never nearer (the run) → reached (bar 13) → a slow creep (14–16) → it becomes the sheet (17)
  function endK(t) {
    if (t < B.arrive[0]) return K0;
    if (t < B.arrive[1]) return Math.exp(lerp(Math.log(K0), Math.log(K1), eio(seg(t, ...B.arrive))));
    if (t < B.push) return Math.exp(lerp(Math.log(K1), Math.log(K2), seg(t, B.arrive[1], B.push)));
    return Math.exp(lerp(Math.log(K2), 0, pushX(t)));
  }
  // the last push: he does not get out — he walks into the print, up its road, back to the hotel door (then the sheet goes dark)
  function walker(t) {
    const x = seg(t, B.push, B.end); if (x >= .97) return;
    const K = endK(t), r = posterRect(K), d = D0 * Math.pow(30 * CAM0.s / D0, Math.pow(x, 1.15)), h = RUN_H * K2 * d / D0 / K;
    const p2 = 2 * (pos(t) - pos(B.push)), q = Math.floor(p2), f = p2 - q;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], BLOCK_TOP - ART[1]); ctx.clip();
    drawRunner(ctx, PV[0], r[1] + (PV[1] + d) / K, h, q % 2, .7 * Math.sin(Math.PI * f)); ctx.restore();
  }

  const draw = {
    poster(t, typeP = [1, 1, 1], slipOn = true) {
      const p = pos(t);
      // the hook, in the picture: as the caption denies the word, CALIFORNIA slips out of register (a jolt that settles into a misprint)
      // …and on the downbeat of bar 3 it is knocked again, with a flare of the light (the screen's third-bar event)
      const x = p - posAt(1, 2.5), x3 = p - posAt(3, 1), j3 = slipOn && x3 > 0 ? Math.exp(-x3 * 2.2) * Math.min(1, x3 / .12) : 0;
      const a = slipOn && x > 0 ? (6 + 12 * Math.exp(-x * 2.2)) * Math.min(1, x / .12) + 13 * j3 : 0;
      drawHotel(ctx, T, S, { cam: CAM0, stars: 'poster', who: 'sun', sunK: pulse(p) + 1.6 * j3, dash: p, plaque: SIGN, type: { M, p: typeP, texts: typeTexts, slip: [a * .82, a * .57] } });
    },
    road(t) {
      const p = pos(t), cam = camRoad(t), xb = p - posAt(BAR.bell, 1), fb = xb - Math.floor(xb);
      const ringing = t >= B.bellIn[1] && t < B.door;
      drawHotel(ctx, T, S, {
        cam, stars: 'open', who: t < B.door ? 'sun' : 'woman', womanP: seg(t, ...B.womanIn), sunK: pulse(p), dash: p, flame: Math.floor(p * 2),
        bell: .34 * Math.cos(Math.PI * xb), ringsN: ringing ? (fb < .1 ? 1 : fb < .22 ? 2 : fb < .7 ? 3 : 0) : 0, plaque: plaqueAt(t),
      });
      // the shimmer: paper rings around the far light, twinkling on the half-beat, gone once the hotel is a building
      if (cam.s < .3 && t < B.bell) {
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
      // 9.1: the candle flares — two paper rings step out from the flame (the screen's third-bar event)
      if (t >= B.flare[0] && t < B.flare[1]) {
        const [lx, ly] = toScreen(cam, CANDLE[0], CANDLE[1] - 16), xq = p - posAt(BAR.flare, 1), q = Math.min(3, Math.floor(xq * 2));
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], BLOCK_TOP - ART[1]); ctx.clip();
        for (let j = 0; j < 2; j++) {
          const k = q - j; if (k < 0 || k > 2) continue;
          const r = (58 + 34 * k) * cam.s / 1.34, ring = new Path2D();
          ring.arc(lx, ly, r + 6, 0, Math.PI * 2); ring.moveTo(lx + r, ly); ring.arc(lx, ly, r, 0, Math.PI * 2, true);
          paperFill(ctx, T, ring, 'evenodd');
        }
        ctx.restore();
      }
    },
    room(t) {
      const p = pos(t);
      // one fixed composition: the table, and the framed ceiling mirror above it; the reflection is pulled one beat after the table
      const fill = .28 * B.pour.reduce((a, q) => a + eo(seg(t, ...q)), 0);
      drawParty(ctx, T, { refl: seg(t, ...B.refl), fill, bub: (p - posAt(BAR.room, 1)) });
    },
    hall(t) { corridor(t, true); },
    run(t) { corridor(t, false); },
  };
  // bar 12 on: the corridor. First pulled warm and candle-lit (hall), re-inked two beats later without the peach (run); the same geometry
  // and the same steps on both sides of that blade. u counts arches: 8 beats of running (bar 12 and the arrival in bar 13), then he stands.
  function corridor(t, warm) {
    const p = pos(t), x = p - posAt(BAR.hall, 1), K = endK(t), pushing = t >= B.push, standing = t >= B.arrive[1];
    const u = standing ? 16 : stepper(2 * x, .6);
    drawCorridor(ctx, T, warm
      ? { Z: ZH, u, seq: ['rose', 'peach'], candles: true, flame: Math.floor(p * 2), core: 'sun', sunK: pulse(p) }
      : { Z: ZH, u, k: pushing ? K2 / K : 1, seq: ['rose', 'far'], candles: false, core: 'none' });
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!warm) { const r = posterRect(K); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(endPrint(t), r[0], r[1], r[2], r[3]); }
    if (!pushing) {
      const q = Math.floor(2 * x), f = 2 * x - q;
      ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], BLOCK_TOP - ART[1]); ctx.clip();
      if (standing) { const back = eo(seg(t, ...B.back)) - eo(seg(t, ...B.fwd)); drawRunner(ctx, 540, RUN_Y + 14 * back, RUN_H * (1 + .05 * back), 2, .2 * pulse(p)); }   // he has reached it: it is a print. He stands, looks — on 15.1 takes a step back, on 16.1 steps up to it again.
      else drawRunner(ctx, 540, RUN_Y, RUN_H, q % 2, Math.sin(Math.PI * f));
    }
    ctx.restore();
  }
  // the cached opening print (no type, no bands), drawn once in two states
  {
    const mk = (sunK) => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
      paperSheet(c, T, 0, 0, W, H, .6); c.save(); c.beginPath(); c.rect(...ART); c.clip();
      drawHotel(c, T, S, { cam: CAM0, stars: 'poster', who: 'sun', sunK, dash: 0, plaque: SIGN }); c.restore(); return cv;
    };
    POSTER = mk(0); POSTER_HI = mk(1);
  }

  // ---------------- the printed bands: series header (top) and the fixed narration block (foot) ----------------
  // v7: one block of the near ink, full width (x 40–1040), y 1236–1516, on every screen and on the cover (empty there). It holds
  // two sentences per screen: sentence 1 in the upper half, sentence 2 in the lower half, both to the end of the screen.
  // Every sentence is printed by a squeegee pull across its own half (its first row rides the blade, the second row follows half
  // a beat later). On a screen change one pull crosses the whole block: ahead of the blade the old screen's two sentences, behind it
  // the fresh block and the new sentence 1 (when the scene's own full-sheet pull starts on that beat, the block rides that blade).
  // The closing screen is one row, centred in the block. Then the sheet goes down to the near ink in stepped bands (the style's
  // gradient substitute, laid in time) and stays dark to the end: an empty dark ground for a later logo.
  // Hard rule (the film refuses to start otherwise): both sentences end where the next screen's sentence 1 starts; the last screen
  // ends where the fade starts.
  const SER = data.series.header;                           // brand/kimlik/seri.json (copied into script/series.json by tools/gen_lines.mjs)
  const HEAD = [40, SER.y - 30, 1000, 58];
  const ZONE = { s1: [40, BLOCK[1], 1000, 136], s2: [40, BLOCK[1] + 136, 1000, BLOCK[3] - 136] };   // upper half y 1236–1372, lower half 1372–1516
  const PAD = { s1: 18, s2: 16 }, TEXT_Y1 = 1500;           // first row's cap top below its half's top; no row box below y 1500 (safe area)
  const CX = 536, CAP_W = 800;                              // rows centred on x 536, ≤ 800 px wide → inside x 136–936 (safe area 60–940)
  const SIG = { text: tx('sig'), size: SER.size, y: SER.y };
  { ctx.save(); setFont(ctx, 600, SIG.size, 'semi-expanded'); ctx.letterSpacing = '5px'; SIG.w = ctx.measureText(SIG.text).width - 5; ctx.restore(); }
  const STY = { s1: { w: 700, st: 'condensed', ls: '0.6px', ink: PAPER }, s2: { w: 700, st: 'condensed', ls: '0.6px', ink: PAL.peach }, close: { w: 700, st: 'condensed', ls: '1px', ink: PAPER } };
  const fontOf = (c, k, size) => { setFont(c, STY[k].w, size, STY[k].st); c.letterSpacing = STY[k].ls; };
  const halfAfter = (t0) => at(1, 1 + pos(t0) + .5);         // half a beat after t0, on the map
  const same = (a, b) => Math.abs(a - b) < 1e-6;
  const CARDS = [];
  for (const n of data.narration.lines) {
    if (n.slot !== 's1' && n.slot !== 's2') throw new Error(`narration.json ${n.id}: slot must be "s1" or "s2"`);
    if (!['cumle1', 'cumle2', 'kapanis'].includes(n.role)) throw new Error(`narration.json ${n.id}: role must be cumle1 | cumle2 | kapanis`);
    if (n.rows.length > 2) throw new Error(`narration.json ${n.id}: a sentence is at most two rows`);
    let c = CARDS.find(q => q.card === n.card); if (!c) CARDS.push(c = { card: n.card, s1: null, s2: null });
    // a line: t0 = its first row, end = its own t1 (the same formula as tools/gen_lines.mjs); a row's t1 is the end of its half-beat print
    const L = { id: n.id, slot: n.slot, kind: n.role === 'kapanis' ? 'close' : n.slot, t0: at(n.bar, n.beat), end: at(n.bar, n.beat + n.bars_hold * 4) };
    L.rows = n.rows.map((r, j) => ({ id: `${n.id}.${j + 1}`, text: r.text, key: r.key, t0: at(r.bar, r.beat), t1: at(r.bar, r.beat + .5), end: L.end }));
    if (c[n.slot]) throw new Error(`narration.json: screen ${n.card} has two ${n.slot} lines`); c[n.slot] = L;
  }
  CARDS.sort((a, b) => a.card - b.card);
  // one type size for every screen (the block is fixed): the largest size from 56 down to 46 at which every row fits the width
  // and the lower half's second row still ends above y 1500
  const lead = (size) => Math.round(size * 1.13);
  const rowW = (k, size, text) => { fontOf(ctx, k, size); return ctx.measureText(text).width; };
  ctx.save();
  let SIZE = 0;
  for (let size = 56; size >= 46 && !SIZE; size--) {
    const wide = CARDS.some(c => ['s1', 's2'].some(k => c[k] && c[k].kind !== 'close' && c[k].rows.some(r => rowW(k, size, r.text) > CAP_W)));
    const low = ZONE.s2[1] + PAD.s2 + size * .74 + lead(size) + size * .22 > TEXT_Y1;
    if (!wide && !low) SIZE = size;
  }
  if (!SIZE) throw new Error('narration.json: a sentence does not fit the block in two rows at ≥ 46 px (the text is not changed here: shorten it in the script)');
  const place = (L, zone, size, two) => {                   // rows centred on CX; two rows from the zone's top, one row centred in the zone
    L.size = size; fontOf(ctx, L.kind, size);
    L.rows.forEach((r, j) => {
      r.w = ctx.measureText(r.text).width; r.x = CX - r.w / 2;
      if (r.key) { const q = r.text.indexOf(r.key); r.pre = r.text.slice(0, q); r.post = r.text.slice(q + r.key.length); r.wPre = ctx.measureText(r.pre).width; r.wKey = ctx.measureText(r.key).width; }
      r.y = two ? zone[1] + PAD[L.slot] + size * .74 + j * lead(size) : zone[1] + zone[3] / 2 + size * .35;
      r.box = [r.x, r.y - size * .74, r.x + r.w, r.y + size * .22];
    });
  };
  CARDS.forEach((c, i) => {
    if (!c.s1) throw new Error(`narration.json: screen ${c.card} has no s1 line`);
    c.t0 = c.s1.t0; c.in = [c.t0, halfAfter(c.t0)]; c.end = i + 1 < CARDS.length ? CARDS[i + 1].s1.t0 : B.fade[0];
    c.lines = [c.s1, c.s2].filter(Boolean); c.rows = c.lines.flatMap(L => L.rows);
    for (const L of c.lines) if (!same(L.end, c.end)) throw new Error(`narration.json ${L.id}: ends at ${L.end.toFixed(3)}, but the pull that replaces it (${i + 1 < CARDS.length ? 'the next screen' : 'the fade'}) is at ${c.end.toFixed(3)}`);
    if (c.s2 && !(c.s2.t0 >= c.s1.rows[c.s1.rows.length - 1].t1 - 1e-6)) throw new Error(`narration.json ${c.s2.id}: sentence 2 starts before sentence 1 is printed`);
    c.s1.ride = i > 0;                                       // sentence 1 of every screen after the first rides the pull that changes the screen
    if (c.s1.kind === 'close') {                             // the closing row: one row, centred in the whole block, as large as fits (≤ 84 px)
      let size = 84; while (size > SIZE && rowW('close', size, c.s1.rows[0].text) > CAP_W) size -= 2;
      if (c.s1.rows.length !== 1) throw new Error(`narration.json ${c.s1.id}: the closing line is one row`);
      place(c.s1, BLOCK, size, false);
    } else {
      place(c.s1, ZONE.s1, SIZE, c.s1.rows.length > 1);
      if (c.s2) place(c.s2, ZONE.s2, SIZE, c.s2.rows.length > 1);
    }
    for (const L of c.lines) for (const r of L.rows) if (r.box[0] < 60 || r.box[2] > 940 || r.box[3] > TEXT_Y1) throw new Error(`${r.id}: outside the safe area`);
  });
  ctx.restore();
  const wbox = (z) => [z[0] - 20, z[1] - 6, z[2] + 40, z[3] + 12];
  function paintRow(c, r, k, size) {
    fontOf(c, k, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    if (!r.key) { c.fillStyle = STY[k].ink; c.fillText(r.text, r.x, r.y); return; }
    c.fillStyle = STY[k].ink; c.fillText(r.pre, r.x, r.y); c.fillText(r.post, r.x + r.wPre + r.wKey, r.y);
    c.fillStyle = PAL.peach; c.fillText(r.key, r.x + r.wPre, r.y);
  }
  function bandInk(box) {                                   // the near ink, opaque, with a sliver of bare paper above and below
    paperFill(ctx, T, rectPath(box[0], box[1] - 4, box[2], 4)); paperFill(ctx, T, rectPath(box[0], box[1] + box[3], box[2], 4));
    ink(ctx, { path: rectPath(...box) }, { color: PAL.near, reg: [1.2, -.6], sheen: 1, lw: 1.8 });
  }
  // the rows of one screen at time t (t = Infinity → all printed). sq collects the squeegees of the half-block pulls.
  function drawRows(c, t, seed, sq) {
    for (const L of c.lines) L.rows.forEach((r, j) => {
      if (t < r.t0) return;
      const pr = seg(t, r.t0, r.t1); let clip = null;
      if (pr < 1) {
        if (j === 0 && !L.ride) {                            // the sentence's own pull across its half of the block
          const zb = wbox(L.kind === 'close' ? BLOCK : ZONE[L.slot]); clip = wipeRegion(zb, 'right', pr, seed + r.y, 24, 5);
          if (sq && pr > 0) sq.push({ x: wipeFront(zb, 'right', pr, 24), y0: zb[1] + 10, y1: zb[1] + zb[3] - 10, color: PAL.near });
        } else if (j > 0) clip = wipeRegion([r.box[0] - 10, r.box[1] - 8, r.w + 20, L.size + 16], 'right', pr, seed + r.y, 22, 4);
      }
      ink(ctx, { paint: (cc) => paintRow(cc, r, L.kind, L.size) }, { color: STY[L.kind].ink, reg: [.9, -.6], clip });
    });
  }
  function drawBands(t, sweep) {
    const sq = [];
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(...ART); ctx.clip();
    if (opts.sig !== false) {
      if (SER.band) bandInk(HEAD);
      ink(ctx, { paint: (c) => { setFont(c, 600, SIG.size, 'semi-expanded'); c.letterSpacing = '5px'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(SIG.text, 540 - SIG.w / 2, SIG.y); } }, { color: PAL.peach, reg: [.9, -.6] });
    }
    bandInk(BLOCK);
    const ci = CARDS.findLastIndex(c => t >= c.t0);
    if (ci >= 0) {
      const c = CARDS[ci], prev = CARDS[ci - 1], pc = seg(t, ...c.in);
      if (prev && pc < 1) {                                  // the screen change: one pull across the whole block
        const shared = sweep && same(sweep.t0, c.t0), bx = wbox(BLOCK);
        const reg = shared ? sweep.reg : wipeRegion(bx, 'right', pc, 70 + ci, 26, 5);
        ctx.save(); ctx.clip(inverse(reg), 'evenodd'); drawRows(prev, Infinity, 300 + ci, null); ctx.restore();   // ahead of the blade: the old screen
        ctx.save(); ctx.clip(reg); bandInk(BLOCK); drawRows(c, t, 400 + ci, sq); ctx.restore();                  // behind it: fresh ink, the new sentence 1
        if (!shared && pc > 0) sq.push({ x: wipeFront(bx, 'right', pc, 26), y0: BLOCK[1], y1: BLOCK[1] + BLOCK[3], color: PAL.near });
      } else drawRows(c, t, 400 + ci, sq);
    }
    ctx.restore();
    return sq;
  }
  // the end: the sheet goes down to the near ink in stepped bands (no alpha ramp: each band is an opaque ink stripe that widens until
  // the stripes close), top first; from B.fade[1] the art area is one flat near ink inside the paper border
  const FADE_P = 32, FADE_N = Math.ceil(ART[3] / FADE_P), FADE_D = .3;
  function drawFade(t) {
    const pf = seg(t, ...B.fade); if (pf <= 0) return;
    const path = new Path2D();
    for (let i = 0; i < FADE_N; i++) {
      const f = pf >= 1 ? 1 : eio(clamp((pf - FADE_D * i / (FADE_N - 1)) / (1 - FADE_D))); if (f <= 0) continue;
      const h = f >= 1 ? FADE_P + 2 : FADE_P * f, y = ART[1] + i * FADE_P + (FADE_P - h) / 2;
      path.rect(ART[0] - 6, y, ART[2] + 12, h);
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(...ART); ctx.clip();
    ink(ctx, { path }, { color: PAL.near, reg: INK_REG.near, sheen: pf < 1 ? 1 : 0, lw: 1.8 });
    ctx.restore();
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
    if (sc.id === 'run' && t >= B.push) {                    // the last push: the print at the corridor's end outgrows the art area and becomes the sheet
      const r = posterRect(endK(t)); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(endPrint(t), r[0], r[1], r[2], r[3]);
      walker(t);
    }
    const bsq = drawBands(t, sweeping ? { reg: sweepReg, t0: sc.t0, dir: sc.sweep.dir } : null);
    drawFade(t);
    inkFinish(ctx, T, 0, 0, W, H, .6, 1);
    // squeegees ride the fronts
    for (const q of bsq) squeegee(ctx, [q.x + 6, q.y0 - 14], [q.x + 6, q.y1 + 14], [1, 0], { color: q.color, beads: q.beads, roll: q.x / 24, handle: .45, scale: q.y1 - q.y0 > 200 ? 1 : .8, bead: q.y1 - q.y0 > 200 ? 16 : 12, seed: 4 });
    if (sweeping && ps > 0) {
      const d = sc.sweep.dir, f = wipeFront(BOX, d, ps, 60), o = { beads: sc.sweep.beads, roll: f / 30, handle: .4, scale: 1.4, bead: 26, seed: 3 };
      if (d === 'down') squeegee(ctx, [-30, f + 8], [W + 30, f + 8], [0, 1], o);
      else if (d === 'up') squeegee(ctx, [-30, f - 8], [W + 30, f - 8], [0, -1], o);
      else if (d === 'right') squeegee(ctx, [f + 8, -30], [f + 8, H + 30], [1, 0], o);
      else squeegee(ctx, [f - 8, -30], [f - 8, H + 30], [-1, 0], o);
    }
  }

  // ---------------- texts (readcheck / textcheck) ----------------
  // Every text from its first ink to its own end; nothing is reported once the fade has started (it is the pull that takes the sheet away).
  function texts(t) {
    const out = [], add = (id, text, b, pass) => out.push({ id, text, x0: b[0], y0: b[1], x1: b[2], y1: b[3], ...(pass ? { pass: true } : {}) });
    const on = (id) => { const [a, b] = span(id); return t >= a && t < b; };
    if (t >= B.fade[0]) return out;
    if (opts.sig !== false && on('sig')) add('sig', SIG.text, [540 - SIG.w / 2, SIG.y - 15, 540 + SIG.w / 2, SIG.y + 15]);
    const pb = [PLAQUE[0] + 14, PLAQUE[1] + 8, PLAQUE[0] + PLAQUE[2] - 14, PLAQUE[1] + PLAQUE[3] - 8];
    for (const k of ['hotel', 'california', 'artist']) if (on(k)) add(k, tx(k), TB[k]);
    if (on('sign0')) { const a = toScreen(CAM0, pb[0], pb[1]), b = toScreen(CAM0, pb[2], pb[3]); add('sign0', tx('sign0'), [a[0], a[1], b[0], b[1]], true); }   // the poster's name board (v7: above the block, so visible)
    if (on('plaque2')) { const cam = camRoad(t), a = toScreen(cam, pb[0], pb[1]), b = toScreen(cam, pb[2], pb[3]); add('plaque', tx('plaque2'), [a[0], a[1], b[0], b[1]]); }
    for (const c of CARDS) for (const r of c.rows) if (t >= r.t0 && t < r.end) add(r.id, r.text, r.box);   // from the row's first ink to its screen's end
    return out;
  }

  // ---------------- events (beatcheck): every move's start and end, from the same table ----------------
  const EV = [], ev = (t, type) => { if (t <= DUR + 1e-6) EV.push({ t: +t.toFixed(6), type }); };
  for (const sc of SCENES) if (sc.sweep) { ev(sc.t0, 'sweep'); ev(sc.t1, 'sweep_end'); }
  for (const [k, type] of [['bellIn', 'cam'], ['bellStep', 'cam'], ['doorIn', 'cam'], ['arrive', 'cam'], ['back', 'step'], ['fwd', 'step'], ['flare', 'flare'], ['plaque', 'pull'], ['womanIn', 'pull'], ['refl', 'pull'], ['fade', 'fade']]) { ev(B[k][0], type); ev(B[k][1], type + '_end'); }
  ev(B.push, 'cam'); ev(B.end, 'cam_end'); ev(at(1, 2.5), 'slip'); ev(at(3, 1), 'slip');
  for (const q of B.pour) { ev(q[0], 'pour'); ev(q[1], 'pour_end'); }
  for (const c of CARDS) { if (c.s1.ride) { ev(c.in[0], 'pull'); ev(c.in[1], 'pull_end'); } for (const r of c.rows) { ev(r.t0, 'caption'); ev(r.t1, 'caption_end'); } }
  for (const c of CARDS) ev(c.end, 'caption_out');                                                     // both sentences leave on the screen's end
  for (let b = 0; b < 4; b++) ev(at(BAR.far, 1 + b), 'step');                                         // the approach
  for (let b = 0; b < 16; b++) ev(at(BAR.hall, 1 + b / 2), 'step');                                   // the corridor, the run and the arrival, on the half-beat
  for (let b = 1; b < 8; b++) ev(at(BAR.bell, 1 + b), 'ring');                                        // the bell
  for (const tb of TL.beats) if (tb < B.fade[1] - 1e-6) ev(tb, 'pulse');                             // the light, every beat (until the sheet is dark)
  EV.sort((a, b) => a.t - b.t);

  return { render, texts, DUR, EV, M, CARDS, SIZE, contrast };
}
