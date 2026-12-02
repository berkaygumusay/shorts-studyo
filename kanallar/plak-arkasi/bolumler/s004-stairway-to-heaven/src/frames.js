// frames.js · the three style frames (storyboard stop), drawn with the film's real code (window, stations, compositor, type).
// ?frame=cover | signature | ending
import { STEPS, N_STEPS } from './window.js';
import { BLOCK, kunyeLayout, drawKunye, drawBlock, layoutSentences } from './type.js';
import { TITLE as TY } from './window.js';
const TITLE = (X) => [{ text: X.title1, y: TY.y1, size: 132, ls: 8 }, { text: X.title2, y: TY.y2, size: 132, ls: 8 }, { text: X.artist, y: TY.y3, size: 42, ls: 10, w: 700 }];
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
export function makeFrames(data, g) {
  const X = Object.fromEntries(data.texts.texts.map(t => [t.id, t.text])), SER = data.series.header;
  const SENT = data.narration.lines.map(n => ({ id: n.id, kind: n.role === 'kapanis' ? 'close' : n.role, rows: n.rows.map(r => ({ text: r.text, key: r.key })) }));
  const KUN = kunyeLayout(g, X.sig, SER);
  layoutSentences(g, SENT, KUN);
  const byId = Object.fromEntries(SENT.map(s => [s.id, s]));
  const overlay = (id) => (O) => { drawBlock(O, id ? byId[id] : null, null, 1); drawKunye(O, KUN); const yb = BLOCK[1] + BLOCK[3]; O.fillStyle = '#0b0a0c'; O.fillRect(0, yb, 1080, 1920 - yb); O.fillRect(0, BLOCK[1], 40, BLOCK[3]); O.fillRect(1040, BLOCK[1], 40, BLOCK[3]); };
  const FS0 = STEPS.findIndex(s => s.kind === 'front');
  return {
    // frame 0.1: the carved title, the head of light, the top of the stair receding into the door; the block waits empty
    cover: () => ({
      cam: [0, 60, .925], title: TITLE(X), gild: 1, skyI: .2, amb: .15, winI: .9, winCol: [1, .9, .7], sweep: [-40, 700, 1.9, -490], sweepH: 140,
      lit: { head: [2.3, 2.05, 1.6], door: [3.2, 3.15, 3.0], fswall: [1.5, 1.3, .9], border: [.5, .45, .4] },
      stepLight: (i) => i >= FS0 ? [1.5 + .1 * (i - FS0), 1.35 + .1 * (i - FS0), 1.0] : i >= FS0 - 9 ? [.55, .5, .42] : null,
      dust: .6, time: 3, overlay: overlay(null),
    }),
    // s4b, just before the one voice: the hot light has raced up the stair past the drum (halfway = the fourth minute) toward the head
    signature: () => {
      const top = 36;   // light front
      return {
        cam: [0, 1240, 1.22], skyI: .32, skyCol: [.55, .62, .95], haze: .65, amb: .12, winI: 1.1, winCol: [1, .6, .3],
        lit: { drum: [3.0, 1.2, .9], drumhead: [3.1, 2.6, 2.0], head: [.7, .55, .4], border: [1.1, .55, .35] },
        stepLight: (i) => i <= top ? [3.2, 1.35, .55] : i <= top + 2 ? [1.6 / (i - top), .6 / (i - top), .25 / (i - top)] : null,
        quarryLight: (q) => { const d = Math.hypot(q.c[0] - 178, q.c[1] - 1418), k = Math.max(0, 1 - d / 640) ** 1.4, b = q.c[1] > 1250 ? .35 : 0; return k + b > 0 ? [1.3 * k + b, .38 * k + .12 * b, .25 * k + .06 * b] : null; },
        stations: { drum: { hit: 1 } }, dust: 1, time: 50, bloom: .7, overlay: overlay('s4b'),
      };
    },
    // s6: the whole window, every step lit by the same free daylight up to the door; the closing line
    ending: () => ({
      cam: [0, 1150, .29], title: TITLE(X), gild: 1, skyI: .35, skyCol: [.75, .82, 1], amb: .16, winI: 1.2, winCol: [1, .95, .85], sweep: [-60, 640, 1.2, -500], sweepH: 150,
      lit: { head: [2.5, 2.4, 2.1], door: [3.2, 3.2, 3.1], fswall: [2.2, 2.1, 1.8], border: [1.6, 1.6, 1.5], lady: [.8, .8, .8], guitar: [1.5, 1.5, 1.4], recorder: [1.5, 1.5, 1.4], sleeve: [1.6, 1.6, 1.5], disc: [1.4, 1.4, 1.4], road: [1.7, 1.7, 1.6], tree: [1.7, 1.7, 1.6], drum: [1.5, 1.5, 1.4], hearth: [1.5, 1.5, 1.4], fire: [2.4, 1.8, 1.2], players: [1.5, 1.5, 1.4] },
      stepLight: (i) => [2.3, 2.25, 2.05], quarryLight: () => [.9, .95, 1.1],
      stations: { record: { slide: 1 }, road: { grow: 1 }, lady: { reach: 0, mood: 'calm', gold: 6 } }, dust: .5, time: 70, overlay: overlay('s6'),
    }),
  };
}
