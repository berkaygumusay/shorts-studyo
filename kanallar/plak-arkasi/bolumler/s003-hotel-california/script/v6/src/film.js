// film.js · "Hotel California" (Şarkıların Hikâyeleri No. 003): schedule, cameras, captions, TEXTS, EV.
// Every time below is read from timeline.json as (bar, beat) through TL.at — no seconds are written in this file.
// Every on-screen string comes from script/narration.json or script/texts.json.
import { makeTL } from './timeline.js';
import { makeTextures, paperSheet, ink, wipeRegion, wipeFront, squeegee, inkFinish, rectPath, clamp, lerp } from './silk.js';
import { W, H, PAPER, PAL, ART, VP, PLAQUE, CANDLE, buildHotel, drawHotel, measureType, typeBoxes, toScreen, setFont, paperFill, inverse, contrast } from './hotel.js';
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

  // ---------------- schedule (bars; 16 bars = the song's instrumental intro, narration template v2.1: 6 screens) ----------------
  // poster 1–3 · road 4, bell 5–6 · door 7–9 · mirror + champagne 10–11, corridor / run 12 · the exit is the poster 13–15.2 · push 15.3–16.3 · title 16.3–end
  // Every screen has a picture event on the downbeat of its third bar: 3.1 the word slips again · 6.1 the camera steps in on the bell ·
  // 9.1 the candle flares · 12.1 the pull into the corridor · 15.1 he steps back.
  const B = {
    far: at(4, 1), bell: at(5, 1), door: at(7, 1), room: at(10, 1), hall: at(12, 1), run: at(12, 3), push: at(15, 3), end: span('hotel_b')[0],
    bellIn: half(5, 1), bellStep: half(6, 1), doorIn: [at(7, 1), at(7, 2)], womanIn: half(7, 1), flare: [at(9, 1), at(9, 3)],
    plaque: [span('plaque2')[0], at(1, 1 + pos(span('plaque2')[0]) + .5)],
    refl: half(10, 2), pour: [half(10, 3), half(11, 1), half(11, 3)],
    arrive: [at(13, 1), at(14, 1)], back: half(15, 1),
    type: ['hotel_b', 'california_b', 'artist_b'].map(id => [span(id)[0], at(1, 1 + pos(span(id)[0]) + .5)]),
  };
  const SCENES = [
    { id: 'poster', t0: -1 },
    { id: 'road', t0: B.far, sweep: { dir: 'down', beads: [{ t0: 0, t1: 1, color: PAL.mid }] } },
    { id: 'room', t0: B.room, sweep: { dir: 'up', beads: [{ t0: 0, t1: 1, color: PAL.mid }] } },
    { id: 'hall', t0: B.hall, sweep: { dir: 'right', beads: [{ t0: 0, t1: .34, color: PAL.rose }, { t0: .34, t1: .68, color: PAL.peach }, { t0: .68, t1: 1, color: PAL.sun }] } },
    { id: 'run', t0: B.run, sweep: { dir: 'left', beads: [{ t0: 0, t1: .5, color: PAL.far }, { t0: .5, t1: 1, color: PAL.rose }] } },   // a re-ink: same corridor, the peach is gone
    { id: 'poster2', t0: B.end },
  ];
  for (const sc of SCENES) if (sc.sweep) sc.t1 = at(1, 1 + pos(sc.t0) + .5);

  // ---------------- layout: the art window ends where the narration band starts ----------------
  const CAP_TOP = 1130;

  // ---------------- cameras of the hotel world ----------------
  const CAM0 = { fx: 540, fy: 1272, cx: 540, cy: 1272, s: 1 };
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
  const RUN_Y = 1112, RUN_H = 280, D0 = (RUN_Y - posterRect(K2)[1]) * K2 - VP[1];   // his feet, in the end-print's own pixels below its vanishing point
  const pushX = (t) => { const x = seg(t, B.push, B.end); return lerp(x, eio(x), .5); };   // a steady pull with a soft start and landing
  // K of the end print over the whole run scene: never nearer (the run) → reached (bar 16) → a slow creep (17–18) → it becomes the sheet (19–20.3)
  function endK(t) {
    if (t < B.arrive[0]) return K0;
    if (t < B.arrive[1]) return Math.exp(lerp(Math.log(K0), Math.log(K1), eio(seg(t, ...B.arrive))));
    if (t < B.push) return Math.exp(lerp(Math.log(K1), Math.log(K2), seg(t, B.arrive[1], B.push)));
    return Math.exp(lerp(Math.log(K2), 0, pushX(t)));
  }
  // the last push: he does not get out — he walks into the print, up its road, back to the hotel door (and the film is at its first frame again)
  function walker(t) {
    const x = seg(t, B.push, B.end); if (x >= .97) return;
    const K = endK(t), r = posterRect(K), d = D0 * Math.pow(30 / D0, Math.pow(x, 1.15)), h = RUN_H * K2 * d / D0 / K;
    const p2 = 2 * (pos(t) - pos(B.push)), q = Math.floor(p2), f = p2 - q;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], CAP_TOP - ART[1]); ctx.clip();
    drawRunner(ctx, 540, r[1] + (VP[1] + d) / K, h, q % 2, .7 * Math.sin(Math.PI * f)); ctx.restore();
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
    poster2(t) { draw.poster(t, B.type.map(q => seg(t, ...q)), false); },
    road(t) {
      const p = pos(t), cam = camRoad(t), xb = p - posAt(5, 1), fb = xb - Math.floor(xb);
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
        const [lx, ly] = toScreen(cam, CANDLE[0], CANDLE[1] - 16), xq = p - posAt(9, 1), q = Math.min(3, Math.floor(xq * 2));
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], CAP_TOP - ART[1]); ctx.clip();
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
      drawParty(ctx, T, { refl: seg(t, ...B.refl), fill, bub: (p - posAt(10, 1)) });
    },
    hall(t) { corridor(t, true); },
    run(t) { corridor(t, false); },
  };
  // bar 12 on: the corridor. First pulled warm and candle-lit (hall), re-inked two beats later without the peach (run); the same geometry
  // and the same steps on both sides of that blade. u counts arches: 8 beats of running (bar 12 and the arrival in bar 13), then he stands.
  function corridor(t, warm) {
    const p = pos(t), x = p - posAt(12, 1), K = endK(t), pushing = t >= B.push, standing = t >= B.arrive[1];
    const u = standing ? 16 : stepper(2 * x, .6);
    drawCorridor(ctx, T, warm
      ? { Z: ZH, u, seq: ['rose', 'peach'], candles: true, flame: Math.floor(p * 2), core: 'sun', sunK: pulse(p) }
      : { Z: ZH, u, k: pushing ? K2 / K : 1, seq: ['rose', 'far'], candles: false, core: 'none' });
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!warm) { const r = posterRect(K); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(endPrint(t), r[0], r[1], r[2], r[3]); }
    if (!pushing) {
      const q = Math.floor(2 * x), f = 2 * x - q;
      ctx.beginPath(); ctx.rect(ART[0], ART[1], ART[2], CAP_TOP - ART[1]); ctx.clip();
      if (standing) { const back = eo(seg(t, ...B.back)); drawRunner(ctx, 540, RUN_Y + 14 * back, RUN_H * (1 + .05 * back), 2, .2 * pulse(p)); }   // he has reached it: it is a print. He stands, looks — and on 15.1 takes a step back.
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

  // ---------------- the printed bands: series header (top) and the two narration strips ----------------
  // v6: two slots, one sentence each (narration.json "slot"). TOP = the main sentence: the screen's heading, bare-paper type, the
  // largest, held from its t0 to its own end. BOTTOM = one sentence at a time: first the detail (smaller, lighter cut, paper ink),
  // then the connector (a peach label with near-ink type, lying on the strip itself). When the connector's t0 arrives one squeegee
  // pass crosses the bottom strip: the detail is still there ahead of the blade, behind it the strip is fresh and the label is printed.
  // Every line ends on its own t1 (bar, beat + bars_hold): the detail's is the connector's t0, the main's and the connector's are the
  // next screen's first beat. The strips are a thin, overprinted ink (STRIP_A of the near ink): the picture reads through them.
  // Screens 2–6 carry the two strips at the foot of the art window; the title screen prints them in the sky under the title, so the
  // door and the sun of the poster stay open.
  const SER = data.series.header;                           // brand/kimlik/seri.json (copied into script/series.json by tools/gen_lines.mjs)
  const HEAD = [40, SER.y - 30, 1000, 58];
  const STRIP_A = .85, CAP_W = 790;
  const GEO = {
    foot: { top: CAP_TOP, a: 140, b: 130, main: [58, 44, 58, 60], one: 84, det: [46, 34, 53, 50], lab: [50, 78], big: [56, 80] },   // main [max, min, first baseline, leading]; det likewise; lab [type, height] = the label under a two-row heading; big = under a one-row heading
    sky: { top: 648, a: 112, b: 108, main: [50, 40, 46, 52], one: 70, det: [42, 32, 45, 44], lab: [44, 66], big: [50, 72] },        // under EAGLES · 1976, over the roofline; the door and the sun stay open
  };
  const SIG = { text: tx('sig'), size: SER.size, y: SER.y };
  { ctx.save(); setFont(ctx, 600, SIG.size, 'semi-expanded'); ctx.letterSpacing = '5px'; SIG.w = ctx.measureText(SIG.text).width - 5; ctx.restore(); }
  const STY = { main: { w: 700, st: 'condensed', ls: '0.6px' }, detail: { w: 600, st: 'condensed', ls: '0.8px' }, conn: { w: 800, st: 'condensed', ls: '1px' } };
  const fontOf = (c, k, size) => { setFont(c, STY[k].w, size, STY[k].st); c.letterSpacing = STY[k].ls; };
  const halfAfter = (t0) => at(1, 1 + pos(t0) + .5);         // half a beat after t0, on the map
  const same = (a, b) => Math.abs(a - b) < 1e-6;
  const CARDS = [];
  for (const n of data.narration.lines) {
    if (n.slot !== 'top' && n.slot !== 'bottom') throw new Error(`narration.json ${n.id}: slot must be "top" or "bottom"`);
    let c = CARDS.find(q => q.card === n.card); if (!c) CARDS.push(c = { card: n.card, top: null, bottom: [] });
    // a line: t0 = its first row, end = its own t1 (the same formula as tools/gen_lines.mjs); a row's t1 is the end of its half-beat print
    const L = { id: n.id, kind: n.slot === 'top' ? 'main' : n.role === 'bag' ? 'conn' : 'detail', t0: at(n.bar, n.beat), end: at(n.bar, n.beat + n.bars_hold * 4) };
    L.in = [L.t0, halfAfter(L.t0)];
    L.rows = n.rows.map((r, j) => ({ id: `${n.id}.${j + 1}`, text: r.text, key: r.key, t0: at(r.bar, r.beat), t1: at(r.bar, r.beat + .5), end: L.end }));
    if (L.kind === 'conn' && L.rows.length !== 1) throw new Error(`narration.json ${n.id}: a connector is one row`);
    if (n.slot === 'top') { if (c.top) throw new Error(`narration.json: screen ${n.card} has two top lines`); c.top = L; } else c.bottom.push(L);
  }
  const CLEAR = [B.end, halfAfter(B.end)];
  CARDS.forEach((c, i) => {
    if (!c.top) throw new Error(`narration.json: screen ${c.card} has no top line`);
    const g = c.g = i === 0 ? GEO.sky : GEO.foot; c.sky = i === 0;
    c.ZA = [40, g.top, 1000, g.a]; c.ZB = [40, g.top + g.a, 1000, g.b]; c.all = [40, g.top, 1000, g.a + g.b];
    c.t0 = c.top.t0; c.in = [c.t0, halfAfter(c.t0)]; c.end = i + 1 < CARDS.length ? CARDS[i + 1].top.t0 : CLEAR[0];
    // A sentence can only leave under a pull: the next sentence of its strip, the next screen, or the closing reprint. Anything else is a data error.
    c.bottom.sort((a, b) => a.t0 - b.t0);
    if (!same(c.top.end, c.end)) throw new Error(`narration.json ${c.top.id}: the main sentence must end where the next screen starts`);
    c.bottom.forEach((L, j) => { const until = j + 1 < c.bottom.length ? c.bottom[j + 1].t0 : c.end; if (!same(L.end, until)) throw new Error(`narration.json ${L.id}: ends at ${L.end.toFixed(3)}, but the pull that replaces it is at ${until.toFixed(3)}`); });
    ctx.save();
    const fit = (L, max, min) => { let size = max; for (; size > min; size -= 2) { fontOf(ctx, L.kind, size); if (Math.max(...L.rows.map(r => ctx.measureText(r.text).width)) <= CAP_W) break; } fontOf(ctx, L.kind, size); L.rows.forEach(r => { r.w = ctx.measureText(r.text).width; r.x = 540 - r.w / 2; if (r.key) { const q = r.text.indexOf(r.key); r.pre = r.text.slice(0, q); r.post = r.text.slice(q + r.key.length); r.wPre = ctx.measureText(r.pre).width; r.wKey = ctx.measureText(r.key).width; } }); L.size = size; };
    const box = (r, size) => { r.box = [r.x, r.y - size * .74, r.x + r.w, r.y + size * .22]; };
    const two = c.top.rows.length > 1;
    fit(c.top, two ? g.main[0] : g.one, g.main[1]);
    c.top.rows.forEach((r, j) => { r.y = two ? c.ZA[1] + g.main[2] + j * g.main[3] : c.ZA[1] + g.a / 2 + c.top.size * .35; box(r, c.top.size); });
    for (const L of c.bottom) {
      if (L.kind === 'conn') {                               // the label lies centred on the strip; its type never outgrows the heading
        const [max, lh] = two ? g.lab : g.big; fit(L, Math.min(max, c.top.size - 4), 30);
        const r = L.rows[0], ly = c.ZB[1] + (g.b - lh) / 2;
        L.label = [r.x - 30, ly, r.w + 60, lh]; r.y = ly + lh / 2 + L.size * .35; box(r, L.size);
      } else {
        fit(L, g.det[0], g.det[1]);
        L.rows.forEach((r, j) => { r.y = L.rows.length > 1 ? c.ZB[1] + g.det[2] + j * g.det[3] : c.ZB[1] + g.b / 2 + L.size * .35; box(r, L.size); });
      }
    }
    c.lines = [c.top, ...c.bottom]; c.rows = c.lines.flatMap(L => L.rows);
    ctx.restore();
  });
  const wbox = (z) => [z[0] - 20, z[1] - 6, z[2] + 40, z[3] + 12];
  function paintRow(c, r, k, size, ink0 = PAPER) {
    fontOf(c, k, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    if (!r.key) { c.fillStyle = ink0; c.fillText(r.text, r.x, r.y); return; }
    c.fillStyle = ink0; c.fillText(r.pre, r.x, r.y); c.fillText(r.post, r.x + r.wPre + r.wKey, r.y);
    c.fillStyle = PAL.peach; c.fillText(r.key, r.x + r.wPre, r.y);
  }
  function bandInk(box, alpha = 1) {                        // a near-ink strip with a sliver of bare paper above and below
    paperFill(ctx, T, rectPath(box[0], box[1] - 4, box[2], 4)); paperFill(ctx, T, rectPath(box[0], box[1] + box[3], box[2], 4));
    ink(ctx, { path: rectPath(...box) }, { color: PAL.near, reg: [1.2, -.6], sheen: 1, lw: 1.8, alpha });
  }
  // one screen's two strips at time t (t = Infinity → its last state: the heading and the last sentence of the bottom strip).
  // sq collects the squeegees riding the strip pulls. sweep = the scene's own full-sheet pull, if one is running: a bottom-strip
  // change that starts on the same beat and runs the same way rides that blade instead of a second one.
  function drawCard(c, t, seed, sq, sweep) {
    const rowInk = (L, r, lead, tt) => {                    // a row is pulled left → right over half a beat; the first row of a sentence rides the strip's own blade
      if (tt < r.t0) return; const pr = seg(tt, r.t0, r.t1); ctx.save();
      if (!lead && pr < 1) ctx.clip(wipeRegion([r.box[0] - 10, r.box[1] - 8, r.w + 20, L.size + 16], 'right', pr, seed + r.y, 22, 4));
      ink(ctx, { paint: (cc) => paintRow(cc, r, L.kind, L.size) }, { color: PAPER, reg: [.9, -.6] }); ctx.restore();
    };
    const sentence = (L, tt = t) => {
      if (L.kind !== 'conn') { L.rows.forEach((r, j) => rowInk(L, r, j === 0, tt)); return; }
      ink(ctx, { path: rectPath(...L.label) }, { color: PAL.peach, reg: [1.4, -.8], sheen: 1, trap: 1, lw: 1.8 });
      ink(ctx, { paint: (cc) => paintRow(cc, { ...L.rows[0], key: null }, 'conn', L.size, PAL.near) }, { color: PAL.near, reg: [.8, -.5] });
    };
    bandInk(c.ZA, STRIP_A); sentence(c.top);
    const bi = c.bottom.findLastIndex(L => t >= L.t0); if (bi < 0) return;
    const cur = c.bottom[bi], old = c.bottom[bi - 1], bx = wbox(c.ZB), p = seg(t, ...cur.in);
    let reg = null;                                         // the printed side of the pass that brings cur (null = the pass is over)
    if (p < 1) {
      const shared = sweep && sweep.dir === 'right' && same(sweep.t0, cur.t0);
      reg = shared ? sweep.reg : wipeRegion(bx, 'right', p, seed + bx[1] + 7 * bi, 24, 5);
      if (!shared && p > 0 && sq) {
        const q = { x: wipeFront(bx, 'right', p, 24), y0: bx[1] + 6, y1: bx[1] + bx[3] - 6, color: PAL.near };
        if (cur.kind === 'conn') {                          // the blade carries the label's peach where the label is, the strip's ink beside it
          const Y0 = q.y0 - 14, LB = q.y1 + 14 - Y0, a = (cur.label[1] - Y0) / LB, b = (cur.label[1] + cur.label[3] - Y0) / LB;
          q.beads = [{ t0: 0, t1: a, color: PAL.near }, { t0: a, t1: b, color: PAL.peach }, { t0: b, t1: 1, color: PAL.near }];
        }
        sq.push(q);
      }
    }
    // ahead of the blade: the strip with the old sentence (or the picture, if the strip is new). Behind it: the fresh strip and the new sentence.
    // The two clips are complementary, so the thin strip ink is laid exactly once everywhere.
    if (old && reg) { ctx.save(); ctx.clip(inverse(reg), 'evenodd'); bandInk(c.ZB, STRIP_A); sentence(old, Infinity); ctx.restore(); }
    ctx.save(); if (reg) ctx.clip(reg); bandInk(c.ZB, STRIP_A); sentence(cur); ctx.restore();
  }
  function drawBands(t, sweep) {
    const sq = [], sweepReg = sweep ? sweep.reg : null;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(...ART); ctx.clip();
    if (opts.sig !== false) {
      if (SER.band) bandInk(HEAD);
      ink(ctx, { paint: (c) => { setFont(c, 600, SIG.size, 'semi-expanded'); c.letterSpacing = '5px'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(SIG.text, 540 - SIG.w / 2, SIG.y); } }, { color: PAL.peach, reg: [.9, -.6] });
    }
    const ci = CARDS.findLastIndex(c => t >= c.t0);
    if (ci >= 0 && t < CLEAR[1]) {
      const c = CARDS[ci], prev = CARDS[ci - 1], pc = seg(t, ...c.in), pOut = seg(t, ...CLEAR);
      ctx.save();
      if (pOut > 0) ctx.clip(inverse(wipeRegion(wbox(c.all), 'right', pOut, 99, 26, 5)), 'evenodd');     // the last screen is printed over by the poster
      if (pc < 1 && prev) {                                                                            // the old screen (heading + its last sentence), ahead of the blade
        // strips in the sky are printed over by the scene's own full-sheet pull; strips at the foot by the pull that brings the new heading
        const gone = prev.sky ? sweepReg : wipeRegion(wbox(prev.all), 'right', pc, 70 + ci, 26, 5);
        ctx.save(); if (gone) ctx.clip(inverse(gone), 'evenodd'); drawCard(prev, Infinity, 300 + ci, null, null); ctx.restore();
        if (!prev.sky && pc > 0) sq.push({ x: wipeFront(wbox(prev.all), 'right', pc, 26), y0: prev.all[1], y1: prev.all[1] + prev.all[3], color: PAL.near });
      }
      const inBox = prev && !prev.sky ? wbox(prev.all) : wbox(c.ZA);
      ctx.save(); if (pc < 1) ctx.clip(wipeRegion(inBox, 'right', pc, 70 + ci, 26, 5)); drawCard(c, t, 400 + ci, pc >= 1 ? sq : null, sweep); ctx.restore();   // the new one, behind it
      ctx.restore();
      if (pc > 0 && pc < 1 && (!prev || prev.sky)) sq.push({ x: wipeFront(inBox, 'right', pc, 26), y0: c.ZA[1], y1: c.ZA[1] + c.ZA[3], color: PAL.near });
      if (pOut > 0 && pOut < 1) sq.push({ x: wipeFront(wbox(c.all), 'right', pOut, 26), y0: c.all[1], y1: c.all[1] + c.all[3], color: PAL.mid });
    }
    ctx.restore();
    return sq;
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
    const tp = B.type.map(q => seg(t, ...q)), ta = tp.findIndex(p => p > 0 && p < 1);
    if (ta >= 0) {                                           // a small hand squeegee prints the title lines back
      const bx = [[100, 320, 880, 100], [100, 410, 880, M.calCap + 60], [100, TB.artist[1] - 20, 880, 70]][ta], x = wipeFront(bx, 'right', tp[ta], 30);
      squeegee(ctx, [x + 6, bx[1] - 6], [x + 6, bx[1] + bx[3] + 6], [1, 0], { color: PAL.peach, roll: x / 24, handle: .4, scale: .9, bead: 14, seed: 6 });
    }
  }

  // ---------------- texts (readcheck / textcheck) ----------------
  function texts(t) {
    const out = [], add = (id, text, b, pass) => out.push({ id, text, x0: b[0], y0: b[1], x1: b[2], y1: b[3], ...(pass ? { pass: true } : {}) });
    const on = (id) => { const [a, b] = span(id); return t >= a && t < b; }, last = t >= DUR - 1e-6;
    if (opts.sig !== false) add('sig', SIG.text, [540 - SIG.w / 2, SIG.y - 15, 540 + SIG.w / 2, SIG.y + 15]);
    const pb = [PLAQUE[0] + 14, PLAQUE[1] + 8, PLAQUE[0] + PLAQUE[2] - 14, PLAQUE[1] + PLAQUE[3] - 8];
    for (const sfx of ['', '_b']) {
      for (const k of ['hotel', 'california', 'artist']) if (on(k + sfx) || (sfx && last)) add(k, tx(k + sfx), TB[k]);
      // the opening name board sits under the first screen's bottom strip: once that strip is laid it is covered (not a visible text)
      const c0 = CARDS[0], under = !sfx && c0.bottom.length && t >= c0.bottom[0].in[1] && pb[1] >= c0.ZB[1] && pb[3] <= c0.ZB[1] + c0.ZB[3];
      if ((on('sign0' + sfx) || (sfx && last)) && !under) add('sign0', tx('sign0' + sfx), pb, true);
    }
    if (on('plaque2')) { const cam = camRoad(t), a = toScreen(cam, pb[0], pb[1]), b = toScreen(cam, pb[2], pb[3]); add('plaque', tx('plaque2'), [a[0], a[1], b[0], b[1]]); }
    for (const c of CARDS) for (const r of c.rows) if (t >= r.t0 && t < r.end) add(r.id, r.text, r.box);   // from the row's first ink to its own line's end (the detail leaves when the connector starts)
    return out;
  }

  // ---------------- events (beatcheck): every move's start and end, from the same table ----------------
  const EV = [], ev = (t, type) => { if (t <= DUR + 1e-6) EV.push({ t: +t.toFixed(6), type }); };
  for (const sc of SCENES) if (sc.sweep) { ev(sc.t0, 'sweep'); ev(sc.t1, 'sweep_end'); }
  for (const [k, type] of [['bellIn', 'cam'], ['bellStep', 'cam'], ['doorIn', 'cam'], ['arrive', 'cam'], ['back', 'step'], ['flare', 'flare'], ['plaque', 'pull'], ['womanIn', 'pull'], ['refl', 'pull']]) { ev(B[k][0], type); ev(B[k][1], type + '_end'); }
  ev(B.push, 'cam'); ev(B.end, 'cam_end'); ev(at(1, 2.5), 'slip'); ev(at(3, 1), 'slip');
  for (const q of B.type) { ev(q[0], 'pull'); ev(q[1], 'pull_end'); }
  for (const q of B.pour) { ev(q[0], 'pour'); ev(q[1], 'pour_end'); }
  for (const c of CARDS) for (const r of c.rows) { ev(r.t0, 'caption'); ev(r.t1, 'caption_end'); }
  for (const c of CARDS) for (const L of c.lines) ev(L.end, 'caption_out');                           // each sentence leaves on its own t1
  ev(CLEAR[0], 'pull'); ev(CLEAR[1], 'pull_end');
  for (let b = 0; b < 4; b++) ev(at(4, 1 + b), 'step');                                               // the approach
  for (let b = 0; b < 16; b++) ev(at(12, 1 + b / 2), 'step');                                         // the corridor, the run and the arrival, on the half-beat
  for (let b = 1; b < 8; b++) ev(at(5, 1 + b), 'ring');                                               // the bell
  for (const tb of TL.beats) if (tb < DUR - 1e-6) ev(tb, 'pulse');                                    // the light, every beat
  EV.sort((a, b) => a.t - b.t);

  return { render, texts, DUR, EV, M, CARDS, contrast };
}
