// Browser contract: initialize all data and fonts, then expose deterministic frames and text bounds.
import { frameAt, loadSchedule, readJSON } from './zaman.js';
import { DEFAULT_PALETTE, drawScene } from './sahne.js';
import { drawNarration, layoutNarration } from './metin.js';
import { drawCredit, drawProgram, END_GROUND, layoutCredit, loadLogo } from './marka.js';
import { drawCover } from './kapak.js';
import { makeSchedule } from './plan.mjs';

const query = new URLSearchParams(location.search);
const cover = query.get('cover') === '1';
const style = query.get('stil');
const [savedSchedule, channel, narration, selection] = await Promise.all([
  loadSchedule(Boolean(style)), readJSON('script/kanal.json'), readJSON('script/narration.json'),
  style ? readJSON('stil/oneriler.json') : readJSON('stil/secim.json', { optional: true }),
]);
const chosen = style ? selection.oneriler.find(({ id }) => id === style) : selection;
if (style && !chosen) throw new Error(`Unknown style: ${style}`);
const palette = chosen?.palet ?? DEFAULT_PALETTE;
const profile = channel.profil;
const schedule = savedSchedule ?? makeSchedule(narration, profile, null, null);
document.documentElement.lang = profile.dil;
const [, logo] = await Promise.all([
  document.fonts.load('900 64px Montserrat'), cover ? null : loadLogo(channel.logo_svg),
]);
await document.fonts.ready;

const canvas = document.querySelector('canvas');
const { w, h } = profile.kare;
const bounds = profile.metin;
canvas.width = w;
canvas.height = h;
const g = canvas.getContext('2d');
const narrationBlocks = cover ? null : layoutNarration(g, schedule.lines, bounds);
const credit = cover ? null : layoutCredit(g, channel);
const program = channel.program_adi.toLocaleUpperCase(profile.dil);

function render(time) {
  if (style && time >= schedule.dur) throw new Error('Style sample time exceeds the film duration');
  const frame = frameAt(schedule, cover ? schedule.lines[0].t0 : time);
  const boxes = [];
  g.save();
  if (frame.fade < 1) {
    g.save();
    drawScene(g, { frame, profile, palette, style: chosen });
    g.restore();
  }
  if (cover) {
    boxes.push(drawCover(g, narration.baslik, profile));
  } else {
    if (frame.fade > 0) {
      g.globalAlpha = frame.fade;
      g.fillStyle = END_GROUND;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
    }
    if (frame.line) {
      const { id } = frame.line;
      boxes.push(drawNarration(g, id, narrationBlocks.get(id), bounds, palette));
    }
    if (frame.program) boxes.push(drawProgram(g, program, frame, bounds, w));
    if (frame.creditOpacity > 0) boxes.push(...drawCredit(g, credit, frame, bounds, palette, logo));
  }
  g.restore();
  return boxes;
}

let cachedTime;
let cachedBoxes;
window.DUR = schedule.dur;
window.render = (time) => {
  cachedBoxes = render(time);
  cachedTime = time;
};
window.TEXTS = (time) => {
  if (cachedTime !== time) window.render(time);
  return cachedBoxes;
};
window.render(0);
window.READY = true;
