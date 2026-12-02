// film.js · "Stairway to Heaven" (Şarkıların Hikâyeleri No. 003, stained-glass).
// One tall lancet; a gold-glass stair climbs through a cobalt night to a doorway of light. The glass lights piece by piece.
// Every time is read from timeline.json as (bar, beat) through TL.at; nothing here is written in seconds except the 2-frame shake
// of the drum hit and the 8 fps stepping of the figures (properties of the medium, not of the music).
// Every on-screen string comes from script/narration.json, script/texts.json or script/series.json.
//  1 s1a  cover (carved title over the head of light) · 2.1 the camera descends the whole stair · 3.1 a ray finds the lady alone
//  2 s1b  the light leaves her and climbs the first flight, a step per half beat; the camera rises with it
//  3 s2a  the blank sleeve lights · the disc is drawn out in one-beat steps, its label blank · four small marks light, one per beat
//  4 s2b  rings of light leave the disc through the quarries, one per beat; the camera pulls back
//  5 s3a  back at the foot: a gold coin on each step, the step lights harsh gold, she steps up onto it
//  6 s3b  the light softens; green stones slide out of the left landing one per beat: another road, to a tree
//  7 s4a  the guitar and the two recorders glow at the foot (a whisper); the steps light upward, faster and brighter
//  8 s4b  15.1 the drum, halfway up · hot light races to the head · 16.3 the head blazes · 16.4 (the voice) one pane only
//  9 s5a  evening: the hearth pane burns with its own fire; he strums, the other writes a line on each beat
// 10 s5b  the lady again, in evening light: gold slides into her arms, one piece per beat
// 11 s6   the camera rises the whole stair in a wave of free daylight back to the carved title; clouds, grey, the dark ground
import { makeTL, filmEnd } from './timeline.js';
import { makeSchedule } from './schedule.js';
import { clamp, lerp, eio, mulberry } from './lib.js';
import { STEPS, N_STEPS, TITLE as TY, HW } from './window.js';
import { renderScene, toScreen, PLACE } from './scene.js';
import { BLOCK, layoutSentences, drawBlock, kunyeLayout, drawKunye } from './type.js';
import { LOGO, drawEndLogo, logoBoxes } from './endlogo.js';

export function makeFilm(C, CV, comp, data) {
  const TL = makeTL(data.timeline), at = TL.at, pos = TL.pos, END = TL.dur;
  const DUR = filmEnd(TL, data.narration.fade);   // 2026-11-18: the film's length = END + fade.tail_beats (the logo holds ~2 s); the schedule, fade and camera keys stay on END
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  // the sentence schedule (src/schedule.js): the G13 reading schedule, or the voice schedule when audio/voice/dur.json exists (G15).
  // Every event below is written at its NOMINAL bar.beat (narration.json) and moves with the sentence it belongs to; an event in
  // the last half beat of a sentence belongs to the next one (it is that sentence's lead-in).
  const SCH = makeSchedule(TL, data.narration, data.vdur || null, data.vlead || {});
  const NOMS = SCH.lines.map(x => ({ ...SCH.nominal[x.id], shift: SCH.shift(x.id) }));
  const B1 = (bar, beat) => {
    const np = TL.posAt(bar, beat); let sh = 0;
    for (let k = 0; k < NOMS.length; k++) if (np >= NOMS[k].p0 - 1e-9) sh = (k + 1 < NOMS.length && np >= NOMS[k].p1 - .5 - 1e-9) ? NOMS[k + 1].shift : NOMS[k].shift;
    return at(1, 1 + np + sh);
  };
  const after = (t0, n) => at(1, 1 + pos(t0) + n);              // n beats after t0
  const ramp = (t, t0, beats = .5) => t < t0 ? 0 : eio(seg(t, t0, after(t0, beats)));
  const q8 = (t) => Math.floor(t * 8) / 8;                      // figures step at 8 fps
  const X = Object.fromEntries(data.texts.texts.map(q => [q.id, q])), tx = (id) => X[id].text;
  const span = (id) => [X[id].from ? at(...X[id].from) : -1, at(...X[id].to)];
  const SER = data.series.header;
  const FADE = [SCH.t(SCH.fade[0]), SCH.t(SCH.fade[1])];
  const FS0 = STEPS.findIndex(s => s.kind === 'front');         // 48: the first step of the front stair
  const mixc = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u), sc = (c, k) => c && c.map(v => v * k);
  const addc = (a, b) => !a ? b : !b ? a : a.map((v, i) => v + b[i]);

  // ---------------- schedule (bar, beat) ----------------
  const S = {
    sweep: [B1(1, 2), B1(1, 4)], descend: [B1(2, 1), B1(2, 4)], ray: B1(3, 1), proud: B1(3, 1.5),
    climb1: B1(3, 2), leave: B1(3, 2),                                                        // s1b
    sleeve: B1(4, 3), disc: B1(4, 4), slide: [B1(4, 4), B1(5, 1), B1(5, 2)], label: B1(5, 2), marks: [B1(5, 3), B1(5, 4), B1(6, 1), B1(6, 2)],
    spin: B1(6, 3), rings: [[6, 3], [6, 4], [7, 1], [7, 2], [7, 3], [7, 4], [8, 1], [8, 2]].map(q => B1(...q)), recOff: B1(8, 3.5),
    ladyOn: B1(8, 4), coins: [[9, 1], [9, 3], [10, 1], [10, 3]].map(q => B1(...q)),
    soften: [B1(10, 4), B1(11, 4)], stones: [[11, 2], [11, 3], [11, 4], [12, 1], [12, 2]].map(q => B1(...q)), tree: B1(12, 3), roadOff: B1(12, 4.5),
    guitar: B1(13, 1), recorders: B1(13, 2),
    slots4a: [[13, 3], [13, 3.5], [13, 4], [13, 4.5], [14, 1], [14, 1.5], [14, 2], [14, 2.5], [14, 3], [14, 3.5], [14, 4], [14, 4.5]].map(q => B1(...q)),
    drum: B1(15, 1), slots4b: [], blaze: B1(16, 3), voice: B1(16, 4), voiceDim: [B1(17, 1.5), B1(17, 2.5)],
    fire: B1(17, 2), strum: [[18, 1], [18, 2], [18, 3], [18, 4], [19, 1], [19, 2]].map(q => B1(...q)), lines: [[18, 2], [18, 3], [18, 4], [19, 1], [19, 2]].map(q => B1(...q)), fireOff: B1(19, 2.5),
    ladyEve: B1(19, 3), gold: [[19, 4], [20, 1], [20, 2], [20, 3], [20, 4], [21, 1]].map(q => B1(...q)),
    rise: [B1(21, 1.5), B1(21, 4)], day: [B1(21, 1.5), B1(21, 4)], fade: FADE,
  };
  S.logo = [S.fade[1], after(S.fade[1], LOGO.inBeats)];          // the series logo on the dark ground (G5 logo space): from fade.to, in over half a beat
  for (let h = 0; h < 12; h++) S.slots4b.push(after(S.drum, .5 * h + .5));   // 15.1.5 … 16.3: two steps per half beat … the race
  // each step's ignition in s4a (accelerating, by half-beat slots) and s4b (the race), and in s1b (one per half beat)
  const PER4A = [1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 3];   // 32 steps: 0..31 (to the landing beside the drum)
  const ON4 = new Array(N_STEPS).fill(Infinity);
  { let k = 0; S.slots4a.forEach((t0, j) => { for (let n = 0; n < PER4A[j] && k < N_STEPS; n++) ON4[k++] = t0; });
    const rest = N_STEPS - k, per = Math.ceil(rest / S.slots4b.length); S.slots4b.forEach((t0) => { for (let n = 0; n < per && k < N_STEPS; n++) ON4[k++] = t0; }); }
  const ON1 = STEPS.map((_, i) => i < 8 ? after(S.climb1, .5 * i) : Infinity);
  if (!(S.fade[0] > S.gold[5] && S.fade[1] <= END + 1e-6)) throw new Error('narration.json fade: must start after the last event and end inside the film');

  // ---------------- the light program ----------------
  const C_DAWN = [1.95, 1.85, 1.6], C_HARSH = [3.1, 1.95, .5], C_SOFT = [2.05, 2.0, 1.85], C_HOT = [3.2, 1.3, .5], C_HOT2 = [3.2, 2.05, .85], C_DAY = [3.0, 2.95, 2.75];
  const voiceCut = (t) => t >= S.voice ? 0 : 1;                 // 16.4: everything goes out except the door (a light cut, 1/8 beat)
  const vc = (t) => t < S.voice ? 1 : 1 - seg(t, S.voice, after(S.voice, .125));
  const dayU = (y, t) => { const u = seg(t, ...S.day); const front = lerp(2900, -300, eio(u)); return t < S.day[0] ? 0 : clamp((front - y) / -160 + 1); };   // the daylight wave rising from the foot
  const fadeK = (t) => 1 - eio(seg(t, ...S.fade));
  function stepLight(i, t) {
    const st = STEPS[i], y = st.c[1]; let c = null;
    // cover: the front stair glows in the head's light; s1a/s1b: the first flight lights one per half beat, then the light moves on
    if (i >= FS0 && t < S.voice) {
      const j = i - FS0, pk = pos(S.sweep[0]) + (pos(S.sweep[1]) - pos(S.sweep[0])) * j / 8, gl = Math.exp(-(((pos(t) - pk) / .45) ** 2));   // bar 1: a glint climbs the front stair
      c = sc([1.6, 1.45, 1.05], (1 + .1 * j / 8) * (1 + 1.4 * gl));
    }
    if (t >= ON1[i] && t < S.coins[0]) c = sc(C_DAWN, ramp(t, ON1[i], .5) * (1 - ramp(t, S.sleeve, 1)));
    // s3a: bought steps (harsh gold), softened in s3b
    const ci = i < 4 ? S.coins[i] : Infinity;
    if (t >= ci && t < S.guitar) c = sc(mixc(C_HARSH, C_SOFT, ramp(t, S.soften[0], 4)), ramp(t, ci, .25) * (1 - ramp(t, S.roadOff, .5)));
    // s4a/s4b: the music climbs; from the drum on, every lit step is hot
    if (t >= ON4[i] && t < after(S.voice, 1)) {
      const grow = .55 + .45 * clamp(i / 31), hot = ramp(t, S.drum, .25);
      const base = mixc(sc(C_SOFT, grow), mixc(C_HOT, C_HOT2, clamp((2450 - y) / 2000)), hot);
      c = sc(base, ramp(t, ON4[i], .25) * (1 + .25 * ramp(t, S.blaze, .5)) * vc(t));
    }
    if (t >= S.day[0]) c = addc(c && t < S.voice ? c : null, sc(C_DAY, dayU(y, t)));
    return c && sc(c, fadeK(t));
  }
  function quarryLight(q, t) {
    let c = null;
    if (t >= S.rings[0] && t < after(S.recOff, 1)) {                  // s2b: rings of light from the disc
      const [cx, cy] = [PLACE.record[0] - 23, PLACE.record[1] - 64], d = Math.hypot(q.c[0] - cx, q.c[1] - cy);
      let k = 0;
      for (const r0 of S.rings) { if (t < r0) break; const R = 1700 * (pos(t) - pos(r0)) / 2.5, e = Math.abs(d - R); if (e < 170) k = Math.max(k, (1 - e / 170) * clamp(1.25 - R / 1900)); }
      k *= 1 - ramp(t, S.recOff, .5);
      if (k > 0) c = [1.7 * k, 2.0 * k, 3.1 * k];
    }
    if (t >= S.drum && t < after(S.voice, .5)) {                      // s4b: the drum's glow on the glass around it
      const d = Math.hypot(q.c[0] - PLACE.drum[0], q.c[1] - PLACE.drum[1]), k = Math.max(0, 1 - d / 600) ** 1.4 * vc(t) * (.6 + .4 * (1 - ramp(t, after(S.drum, .5), 1)));
      if (k > 0) c = addc(c, [1.3 * k, .36 * k, .24 * k]);
    }
    if (t >= S.day[0]) c = addc(c, sc([.85, .92, 1.15], dayU(q.c[1], t)));
    return c && sc(c, fadeK(t));
  }
  function rayLight(r, t) {
    let k = .78 + .06 * Math.sin(pos(t) * Math.PI * .5 + r.k);   // the head breathes slowly with the beat
    k *= 1 + .6 * Math.exp(-(((pos(t) - pos(S.sweep[1]) - .4 - r.k * 0) / .55) ** 2));   // the glint reaches the door: the head flares once
    let c = [2.3 * k, 2.05 * k, 1.6 * k];
    if (t >= S.drum) c = mixc(c, [3.2, 2.3, 1.15], ramp(t, S.blaze, .5));
    c = sc(c, vc(t));
    if (t >= S.day[0]) c = addc(c, sc([2.5, 2.42, 2.2], dayU(-100, t)));
    return sc(c, fadeK(t) ** 1.6);
  }
  function parts(t) {
    const L = {}, f = fadeK(t);
    const day = (k) => t >= S.day[0] ? sc(C_DAY, .7 * dayU(k, t)) : null;
    // the lady: alone in the ray (s1a), warm when she buys (s3a), evening (s5b)
    let lady = null;
    if (t >= S.ray && t < S.coins[0]) lady = sc([2.1, 2.0, 1.85], ramp(t, S.ray, .5) * (1 - .82 * ramp(t, S.leave, 1)));
    if (t >= S.ladyOn && t < S.guitar) lady = sc(mixc([2.2, 1.9, 1.4], [1.7, 1.75, 1.75], ramp(t, S.soften[0], 4)), ramp(t, S.ladyOn, .5) * (1 - .8 * ramp(t, S.roadOff, .5)));
    if (t >= S.ladyEve) lady = sc([2.15, 1.65, 1.1], ramp(t, S.ladyEve, .5) * (1 - ramp(t, S.rise[0], 1)));
    L.lady = addc(lady, day(2600)); L.ladyGold = t >= S.ladyEve && t < S.rise[1] ? sc([3.1, 2.2, .75], ramp(t, S.ladyEve, .5) * (1 - ramp(t, S.rise[0], 1))) : L.lady;
    L.coin = t >= S.ladyOn && t < S.guitar ? [3.1, 2.1, .6] : null;
    // the record (s2a, s2b)
    const rOff = 1 - ramp(t, S.recOff, .5);
    if (t >= S.sleeve && t < after(S.recOff, 2)) { L.sleeve = sc([.6, .6, .57], ramp(t, S.sleeve) * rOff); if (t >= S.disc) L.disc = sc([1.9, 1.8, 2.6], ramp(t, S.disc) * rOff); if (t >= S.label) L.label = sc([2.0, 1.95, 1.85], ramp(t, S.label) * rOff);
      S.marks.forEach((m, i) => { if (t >= m) L['mark' + i] = sc(i === 3 ? [2.6, 2.6, 2.5] : [2.8, 2.0, .8], ramp(t, m, .25) * rOff); }); }
    // the other road (s3b)
    if (t >= S.stones[0] && t < after(S.roadOff, 2)) { L.road = sc([1.6, 2.0, 1.4], ramp(t, S.stones[0], .25) * (1 - ramp(t, S.roadOff, .5))); if (t >= S.tree) L.tree = sc([1.8, 2.1, 1.6], ramp(t, S.tree, .5) * (1 - ramp(t, S.roadOff, .5))); }
    // the instruments (s4a): a whisper
    if (t >= S.guitar && t < S.voice) { L.guitar = sc([1.15, 1.0, .75], ramp(t, S.guitar, .5)); if (t >= S.recorders) L.recorder = sc([1.15, 1.1, .9], ramp(t, S.recorders, .5)); }
    // the drum (s4b): slams on, then beats with the music; out at the voice
    if (t >= S.drum && t < after(S.voice, .5)) { const p = pos(t) - pos(S.drum), pulse = .75 + .25 * Math.pow(1 - (p % 1), 3); L.drum = sc([3.2, 1.25, .9], pulse * vc(t)); L.drumhead = sc([3.2, 2.8, 2.2], pulse * vc(t)); }
    // the head and its door: the door is the last light standing at 16.4 (one voice) and dims for the evening
    L.door = sc([3.2, 3.15, 3.0], (t < S.voice ? 1 : 1 - .45 * ramp(t, S.voiceDim[0], 1)) * fadeK(t) ** 2.2);
    if (t >= S.day[0]) L.door = sc([3.2, 3.2, 3.15], fadeK(t) ** 2.2);
    L.fswall = sc([1.5, 1.3, .9], vc(t) * fadeK(t));
    if (t >= S.day[0]) L.fswall = addc(L.fswall, sc([2.2, 2.1, 1.8], dayU(400, t) * fadeK(t)));
    L.border = t >= S.drum && t < S.voice ? sc([1.1, .5, .3], ramp(t, S.drum, .25) * vc(t)) : t >= S.day[0] ? sc([1.6, 1.55, 1.45], dayU(1200, t) * f) : null;
    // the hearth (s5a): its own fire
    if (t >= S.fire && t < after(S.fireOff, 2)) { const k = ramp(t, S.fire, .5) * (1 - ramp(t, S.fireOff, 1)); L.fire = sc([3.2, 1.75, .6], k); L.hearth = sc([1.3, 1.0, .7], k); L.players = sc([1.4, 1.05, .7], k); L.paper = sc([2.2, 1.9, 1.4], k); }
    for (const k of ['guitar', 'recorder', 'sleeve', 'disc', 'road', 'tree', 'drum', 'hearth', 'players']) if (t >= S.day[0]) L[k] = addc(t < S.rise[1] ? null : null, sc([1.6, 1.6, 1.5], dayU({ guitar: 2730, recorder: 2730, sleeve: 2100, disc: 2100, road: 1900, tree: 1660, drum: 1418, hearth: 1150, players: 1150 }[k], t) * f));
    return L;
  }
  // sky (the clock) and the room
  const SKY = [   // [time, skyI, skyCol, winI, winCol, amb]
    [0, .26, [.62, .72, 1.0], .55, [1, .92, .75], .15], [S.ladyOn, .26, [.78, .72, .62], .5, [1, .82, .55], .15], [S.soften[1], .3, [.82, .87, 1.0], .55, [.95, .95, .9], .15],
    [S.guitar, .25, [.66, .7, .9], .5, [1, .9, .75], .14], [S.drum, .24, [.9, .65, .55], 1.0, [1, .55, .3], .13], [S.voice, .24, [.5, .55, .85], .35, [.9, .9, 1], .13],
    [S.fire, .22, [.55, .46, .78], .3, [1, .6, .3], .13], [S.ladyEve, .22, [.6, .5, .75], .4, [1, .7, .45], .13], [S.day[0], .42, [.85, .9, 1.0], 1.3, [1, .97, .9], .17],
  ];
  const Qp = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  const SKYK = +(Qp.get('skyk') || 2.5), AMBK = +(Qp.get('ambk') || 1.6), HAZE = +(Qp.get('haze') || .9), EXPO = +(Qp.get('expo') || 1.25);   // the room's light level (v2: unlit glass reads as dim jewel colour); ?skyk=&ambk=&haze=&expo= are review knobs only
  function sky(t) {
    let i = SKY.length - 1; while (i > 0 && SKY[i][0] > t) i--;
    const a = SKY[i], b = SKY[i + 1], u = b ? ramp(t, a[0], 0) && 1 : 1;
    const k = i > 0 ? ramp(t, a[0], 1) : 1, p = SKY[Math.max(0, i - 1)];
    return { skyI: lerp(p[1], a[1], k), skyCol: mixc(p[2], a[2], k), winI: lerp(p[3], a[3], k), winCol: mixc(p[4], a[4], k), amb: lerp(p[5], a[5], k) };
  }

  // ---------------- the lady, the record, the road, the drum, the hearth ----------------
  const STEP_TOP = (k) => { const s = STEPS[k]; return [(s.top[0] + s.top[1]) / 2, s.top[2]]; };
  function ladyState(t) {
    const tq = q8(t);
    let p = [PLACE.lady[0], PLACE.lady[1]], reach = 0, coin = false, mood = tq >= S.proud ? 'proud' : 'calm', gold = 0;
    // s3a: before each coin she reaches out (half a beat), the coin lands on the step, the step lights, she steps up onto it
    S.coins.forEach((c, k) => {
      const r0 = after(c, -.5), up = after(c, .5);
      if (tq >= r0 && tq < up) { reach = Math.max(reach, eio(seg(tq, r0, c)) * (1 - eio(seg(tq, c, up)))); coin = tq < c; }
      if (tq >= up) { const from = k ? STEP_TOP(k - 1) : [PLACE.lady[0], PLACE.lady[1]], to = STEP_TOP(k), u = eio(seg(tq, up, after(up, .5))); p = [lerp(from[0], to[0], u), lerp(from[1], to[1], u)]; }
    });
    if (tq >= S.coins[0]) mood = 'proud';
    if (tq >= S.ladyEve) mood = 'smile';
    S.gold.forEach((g0) => { if (tq >= g0) gold += Math.min(1, eio(seg(tq, g0, after(g0, .5)))); });
    return { pos: p, reach, coin, mood, gold };
  }
  // coins lying on the steps she bought (drawn as small gold pieces in the step)
  function stations(t) {
    const tq = q8(t);
    let slide = 0; S.slide.forEach((s0) => { slide += eio(seg(tq, s0, after(s0, .5))) / 3; });
    const spin = t >= S.spin ? .35 * (pos(t) - pos(S.spin)) : 0;
    let stones = 0; S.stones.forEach((s0) => { stones += eio(seg(tq, s0, after(s0, .5))); });
    let strum = 0; S.strum.forEach((s0) => { const u = seg(tq, s0, after(s0, .5)); if (u > 0 && u < 1) strum = u < .4 ? u / .4 : 1 - (u - .4) / .6; });
    let lines = 0; S.lines.forEach((s0) => { lines += eio(seg(tq, s0, after(s0, .5))); });
    const hit = t >= S.drum && t < S.voice ? (() => { const p = pos(q8(t)) - pos(S.drum); const f = p - Math.floor(p); return f < .15 ? 1 : f < .6 ? 1 - (f - .15) / .45 : 0; })() : 0;
    const coins = t >= S.coins[0] && t < S.guitar ? S.coins.filter(c0 => tq >= c0).map((c0, k) => { const st = STEPS[k]; return [st.c[0] + 6 * st.dir, st.top[2] - 8, Math.min(1, (tq - c0) / .12)]; }) : [];
    return { coins, record: { slide: Math.min(1, slide), spin }, road: { stones, tree: 1 }, drum: { hit }, hearth: { fire: Math.floor(pos(t)) % 3 / 3, strum, lines }, lady: ladyState(t) };
  }

  // ---------------- the camera ----------------
  // keys: [time, x, y, zoom, ease, dip]; between keys the zoom is interpolated in log space (with an optional dip: a travel pulls back
  // while it moves, so a long tilt through the window stays readable); 'lin' = steady drift, 'io' = firm ease, 'in' = accelerating
  // 2026-11-17 (block at y 1400–1680, picture y 180–1390): every framing re-keyed for the taller picture — ×1.1 closer, and the subject
  // that sat on the old key band's centre (y ≈ 775) now sits on the new one's (y ≈ 785), so the frame gains the window below it.
  // The cover / ending framing: the carved title higher (its caps from y ≈ 280, inside the 3:4 band; TO HEAVEN stays inside x 60–940) and the head of light, the door
  // and the top of the front stair filling the picture down to the block.
  const COVER = [0, 60, .925], LADY0 = [-120, 2702, 2.2], LADY3 = [10, 2525, 2.05];
  const CAM = [
    [0, ...COVER], [S.descend[0], 0, 72, .93, 'lin'], [S.descend[1], ...LADY0, 'io', 1.6], [S.ray, -125, 2692, 2.25, 'lin'], [S.climb1, -169, 2596, 3.41, 'io'],
    [after(S.climb1, 3.5), 20, 2524, 1.59, 'io'], [B1(4, 3), 130, 2128, 2.31, 'io', .3], [S.spin, 130, 2119, 2.59, 'lin'],
    [B1(7, 2), 20, 2080, 1.16, 'io'], [B1(8, 3.5), 15, 2064, 1.1, 'lin'],   // the lady at the foot (head top world 2470) stays under the block
    [B1(8, 4.5), -125, 2632, 2.86, 'io', .25], [B1(9, 1), -90, 2710, 2.42, 'io'], [B1(10, 4), -30, 2660, 1.71, 'lin'],
    [B1(11, 1), -90, 1914, 1.76, 'io', .35], [B1(12, 4.5), -100, 1865, 1.89, 'lin'],
    [B1(13, 1), 70, 2636, 2.09, 'io', .45], [B1(13, 3), 70, 2631, 2.04, 'lin'], [S.drum, 70, 1450, 1.43, 'in'], [after(S.drum, .5), 60, 1440, 1.45, 'lin'],
    [S.blaze, 0, 419, 1.38, 'io'], [S.voiceDim[0], 0, 400, 1.45, 'lin'],
    [S.voiceDim[1], -130, 1176, 3.3, 'io', .8], [B1(18, 1), -110, 1172, 3.58, 'lin'], [B1(19, 2.5), -72, 1166, 4.73, 'io'],
    [B1(19, 3.5), 10, 2459, 2.53, 'io', .9], [S.rise[0], 15, 2417, 3.52, 'lin'],
    [S.rise[1], ...COVER, 'io', .7], [after(END, 1), 0, 70, .95, 'lin'],
  ];
  function cam(t) {
    let i = CAM.length - 1; while (i > 0 && CAM[i][0] > t) i--;
    const k0 = CAM[i], k1 = CAM[i + 1]; if (!k1) return [k0[1], k0[2], k0[3]];
    const raw = seg(t, k0[0], k1[0]), e = k1[4] === 'io' ? eio(raw) : k1[4] === 'in' ? raw * raw * (3 - 2 * raw) * .4 + raw * raw * raw * .6 : raw;
    const dip = k1[5] || 0, z = Math.exp(lerp(Math.log(k0[3]), Math.log(k1[3]), e) - dip * Math.sin(Math.PI * e));
    let x = lerp(k0[1], k1[1], e), y = lerp(k0[2], k1[2], e);
    const df = Math.floor((t - S.drum) * 30);                  // the drum hit: a 2-frame shake (STYLE §5)
    if (df >= 0 && df < 2) { x += (df ? -5 : 6) / z; y += (df ? 3 : -4) / z; }
    return [x, y, z];
  }

  // ---------------- type: block, künye, fade ----------------
  const g = C.O;
  const SENT = data.narration.lines.map(n => ({ id: n.id, text: n.text, kind: n.role === 'kapanis' ? 'close' : n.role, t0: SCH.t(SCH.byId[n.id].p0), end: SCH.t(SCH.byId[n.id].p1), rows: n.rows.map(r => ({ text: r.text, key: r.key })) })).sort((a, b) => a.t0 - b.t0);
  SENT.forEach(L => { L.t1 = after(L.t0, .25); });
  const KUN = kunyeLayout(g, tx('sig'), SER), SIGBOX = KUN.box;
  const LAYOUT = layoutSentences(g, SENT, KUN);
  SENT.forEach((L, i) => { const end = i + 1 < SENT.length ? SENT[i + 1].t0 : S.fade[0]; if (Math.abs(L.end - end) > 1e-6) throw new Error(`narration.json ${L.id}: ends at ${L.end.toFixed(3)}, must end at ${end.toFixed(3)}`); });
  function overlay(t) {
    return (O) => {
      const i = SENT.findLastIndex(L => t >= L.t0);
      drawBlock(O, i >= 0 ? SENT[i] : null, i > 0 ? SENT[i - 1] : null, i >= 0 ? seg(t, SENT[i].t0, SENT[i].t1) : 1);
      drawKunye(O, KUN);                                         // after the slate and its sentence (the light band repaints the slate)
      O.fillStyle = '#0b0a0c'; O.fillRect(0, BLOCK[1] + BLOCK[3], 1080, 1920 - BLOCK[1] - BLOCK[3]); O.fillRect(0, BLOCK[1], BLOCK[0], BLOCK[3]); O.fillRect(BLOCK[0] + BLOCK[2], BLOCK[1], 1080 - BLOCK[0] - BLOCK[2], BLOCK[3]);   // G4: the foot stays calm
      const pf = seg(t, ...S.fade);                              // the end: the block and its künye go down with the picture, then the dark ground
      if (pf > 0) { O.fillStyle = `rgba(11,10,12,${eio(pf)})`; O.fillRect(0, 0, 1080, 1920); }
      if (t >= S.logo[0]) drawEndLogo(O, seg(t, ...S.logo), pos(t) - pos(S.logo[0]));   // over the finished fade (the overlay is opaque by then)
    };
  }

  // ---------------- the title (carved, world) ----------------
  const TITLE = [{ id: 'title1', text: tx('title1'), y: TY.y1, size: 132, ls: 8 }, { id: 'title2', text: tx('title2'), y: TY.y2, size: 132, ls: 8 }, { id: 'artist', text: tx('artist'), y: TY.y3, size: 42, ls: 10, w: 700 }];
  for (const r of TITLE) { g.save(); g.font = `${r.w || 600} ${r.size}px Cinzel`; g.letterSpacing = r.ls + 'px'; r.wd = g.measureText(r.text).width - r.ls; g.restore(); r.box = [-r.wd / 2, r.y - r.size * .72, r.wd / 2, r.y + r.size * .04]; }
  const sweep = (t) => {   // a parked band of light rests on the carved title (cover, STYLE §9); it rests there again at the end, drifting
    const x = -40 + 60 * Math.sin(pos(t) * .25);
    const I = (t < S.descend[1] ? 1.9 : t >= S.rise[0] ? 1.9 * ramp(t, after(S.rise[1], -1), 1) : 0) * fadeK(t);
    return [x, 700, I, -490];
  };

  // the gilding is revealed by the light (STYLE §4): it goes dark once the camera leaves the cover, and comes back only when the
  // camera has landed on the cover framing at the end (the title does not slide gilded out of the frame top on the way up)
  const gild = (t) => t < S.descend[1] ? 1 : t < S.rise[1] ? 0 : ramp(t, after(S.rise[1], -.25), .75);
  // ---------------- render ----------------
  function state(t) {
    const sk = sky(t);
    return {
      cam: cam(t), title: TITLE, gild: gild(t), ...sk, skyI: sk.skyI * SKYK, amb: sk.amb * AMBK, haze: HAZE, expo: EXPO, sweep: sweep(t), sweepH: 140,
      lit: parts(t), stepLight: (i) => stepLight(i, t), quarryLight: (q) => quarryLight(q, t), rayLight: (r) => rayLight(r, t),
      stations: stations(t),
      pts: t >= S.fire && t < after(S.fireOff, 2) ? [[PLACE.hearth[0] - 30, PLACE.hearth[1] - 20, 160, 1.4 * ramp(t, S.fire, .5) * (1 - ramp(t, S.fireOff, 1)) * (.9 + .1 * Math.sin(pos(t) * 5.1)), [1, .55, .2]]]
         : t >= S.drum && t < S.voice ? [[PLACE.drum[0], PLACE.drum[1] - 30, 180, 1.2 * (1 - ramp(t, after(S.drum, .5), 1)) + .3, [1, .4, .25]]] : [],
      dust: .7, time: pos(t), bloom: .58, grey: eio(seg(t, ...S.fade)), fade: .97 * eio(seg(t, after(S.fade[0], .5), S.fade[1])), overlay: overlay(t),
      tq: q8(t),
    };
  }
  function render(t) { t = clamp(t, 0, DUR); renderScene(C, CV, comp, state(t)); }

  // ---------------- texts (readcheck / textcheck) ----------------
  // Sentences: whole text, the box of its rows, from its print to its end. The carved title: timed in its texts.json spans (cover,
  // and *_b at the end), otherwise reported as passing, and only while wholly visible (in frame, above the block). The künye: its box in the block.
  const LOGOBOX = logoBoxes(g);
  function texts(t) {
    const out = [], add = (id, text, b, pass) => out.push({ id, text, x0: b[0], y0: b[1], x1: b[2], y1: b[3], ...(pass ? { pass: true } : {}) });
    const on = (id) => { if (!X[id]) return false; const [a, b] = span(id); return t >= a && t < b; };
    if (t >= S.logo[0]) { for (const q of LOGOBOX) add(q.id, q.text, q.box, true); return out; }   // the end card: brand, not timed
    if (t >= S.fade[0]) return out;
    if (on('sig')) add('sig', tx('sig'), SIGBOX);
    const c = cam(t);
    for (const r of TITLE) {
      const a = toScreen(c, r.box[0], r.box[1]), z = toScreen(c, r.box[2], r.box[3]), b = [a[0], a[1], z[0], z[1]];
      const vis = b[0] >= 0 && b[2] <= 1080 && b[1] >= 0 && b[3] <= BLOCK[1];
      if (!vis) continue;
      const id = on(r.id) ? r.id : on(r.id + '_b') ? r.id + '_b' : null;
      if (id) add(id, r.text, b); else add(r.id + '_pass', r.text, b, true);
    }
    for (const L of SENT) if (t >= L.t0 && t < L.end) add(L.id, L.text, L.box);
    return out;
  }

  // ---------------- events (beatcheck): every move's start and end, from the same tables ----------------
  const EV = [], ev = (t, type) => { if (t >= 0 && t <= DUR + 1e-6) EV.push({ t: +t.toFixed(6), type }); };
  const pair = (q, type) => { ev(q[0], type); ev(q[1], type + '_end'); };
  for (const k of ['ray', 'proud', 'climb1', 'sleeve', 'disc', 'label', 'spin', 'recOff', 'ladyOn', 'tree', 'roadOff', 'guitar', 'recorders', 'drum', 'blaze', 'voice', 'fire', 'fireOff', 'ladyEve']) ev(S[k], k);
  for (const k of ['sweep', 'descend', 'soften', 'voiceDim', 'rise', 'day', 'fade', 'logo']) pair(S[k], k);
  for (const k of ['slide', 'marks', 'rings', 'coins', 'stones', 'strum', 'lines', 'gold', 'slots4a', 'slots4b']) for (const t0 of S[k]) { ev(t0, k); ev(after(t0, .5), k + '_end'); }
  for (const t0 of ON1) if (t0 < Infinity) ev(t0, 'step');
  for (const k of CAM) if (k[0] > 0 && k[0] <= END) ev(k[0], 'cam');
  for (const L of SENT) { ev(L.t0, 'caption'); ev(L.end, 'caption_out'); }
  for (const tb of TL.beats) if (tb < S.fade[0] - 1e-6) ev(tb, 'pulse');
  EV.sort((a, b) => a.t - b.t);

  const KUNYE = { y: KUN.y, size: KUN.size, cap: +KUN.cap.toFixed(1), ink: '#8d7b55→#725329', box: KUN.box.map(Math.round), ...LAYOUT };
  return { render, texts, DUR, EV, SENT, LAYOUT, KUNYE, S, state, SCH: { mode: SCH.mode, lines: SCH.lines, fade: SCH.fade, needBars: SCH.needBars } };
}
