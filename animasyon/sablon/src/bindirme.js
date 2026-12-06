import { frameAt, loadSchedule, readJSON } from './zaman.js';
import { drawNarration, layoutNarration, sigdir } from './metin.js';
import { drawCredit, drawProgram, layoutCredit, loadLogo } from './marka.js';
import { okunurPanel } from './kontrast.js';
import { drawText } from './yazi.js';
import { drawYorum, layoutYorum, yorumMetni, yorumOpaklik } from './yorum.js';

const OVERLAY_PALETTE = { murekkep: '#f5ecdd', vurgu: '#ffbd59' };

function coverTitle(g, title, profile) {
  const bounds = profile.metin;
  const cropHeight = profile.kare.w * 4 / 3;
  const cropBottom = (profile.kare.h + cropHeight) / 2;
  const bottom = Math.min(cropBottom, bounds.y1) - 30;
  const width = bounds.x1 - bounds.x0;
  const block = sigdir(g, title, { width: width - 64, height: cropHeight / 3 },
    { weight: 900, maxPx: 120, minPx: 72 });
  const top = bottom - block.height;
  const { fill, ink } = okunurPanel(OVERLAY_PALETTE.murekkep, 0xec);
  return () => {
    g.fillStyle = fill;
    g.fillRect(bounds.x0, top - 30, width, block.height + 60);
    return { ...drawText(g, 'cover-title', block, (bounds.x0 + bounds.x1) / 2, top, ink), text: title };
  };
}

export async function kurBindirme({ cover = false } = {}) {
  const [schedule, channel, narration, style] = await Promise.all([
    loadSchedule(), readJSON('script/kanal.json'), cover ? readJSON('script/narration.json') : null,
    readJSON('stil/secim.json', { optional: true }),
  ]);
  const profile = channel.profil;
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
  const palette = style?.palet ?? OVERLAY_PALETTE;
  const panel = okunurPanel(palette.murekkep, 0xe8);
  const title = cover ? coverTitle(g, narration.baslik, profile) : null;
  const blocks = cover ? null : layoutNarration(g, schedule.lines, bounds);
  const credit = cover ? null : layoutCredit(g, channel, schedule.fade);
  const yorum = cover || channel.yorum_karti === false ? null
    : layoutYorum(g, yorumMetni(profile.dil, channel.yorum_karti_metni), bounds);
  const program = channel.program_adi.toLocaleUpperCase(profile.dil);
  const wordmark = channel.kapanis_kunyesi.toLocaleUpperCase(profile.dil);
  const logoText = channel.marka?.logo_yazisi ?? (logo ? '' : 'BID');

  function render(time) {
    g.reset();
    if (title) return [title()];

    const frame = frameAt(schedule, time);
    const boxes = [];
    if (frame.fade > 0) {
      g.globalAlpha = frame.fade;
      g.fillStyle = credit.endGround;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
    }
    if (frame.line) {
      const { id, text } = frame.line;
      boxes.push({ ...drawNarration(g, id, blocks.get(id), bounds, palette, panel), text });
      const opacity = yorum ? yorumOpaklik(schedule.lines, frame.t) : 0;
      if (opacity > 0) {
        const captionTop = bounds.y1 - 26 - blocks.get(id).height;
        boxes.push({ ...drawYorum(g, yorum, bounds, captionTop, palette, opacity, frame.t), text: yorum.text });
      }
    }
    if (frame.program) boxes.push({ ...drawProgram(g, program, frame, bounds, w), text: program });
    if (frame.creditOpacity > 0) {
      for (const box of drawCredit(g, credit, frame, bounds, palette, logo)) {
        const text = box.id === 'kunye' ? wordmark : box.id === 'kunye-program' ? program : logoText;
        boxes.push({ ...box, text });
      }
    }
    return boxes;
  }

  let cachedTime;
  let cachedBoxes;
  window.DUR = schedule.dur;
  window.render = time => {
    cachedBoxes = render(time);
    cachedTime = time;
  };
  window.TEXTS = time => {
    if (cachedTime !== time) window.render(time);
    return cachedBoxes;
  };
  window.render(0);
  window.READY = true;
}
