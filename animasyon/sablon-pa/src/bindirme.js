import { loadSchedule, clamp, readJSON } from './zaman.js';
import { beatIndexAt, frameAt } from './pa-zaman.js';
import { okunurPanel } from './kontrast.js';
import { blockLayout, drawRow, fitText, paFonts } from './pa-yazi.js';
import { drawRecord, drawWordmark } from './logo.js';

function panelFor({ zemin, murekkep }) {
  const luminance = hex => hex.slice(1).match(/../gu).reduce((sum, byte, i) => {
    const v = parseInt(byte, 16) / 255;
    return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
  if (luminance(zemin) < 0.12 && (luminance(murekkep) + 0.05) / (luminance(zemin) + 0.05) >= 7) return { fill: zemin, ink: murekkep };
  const { fill, ink } = okunurPanel(murekkep, 255);
  return fill === '#f5ecddff' ? okunurPanel('#f5ecdd', 255) : { fill, ink };
}

function visibleText(g, boxes, layout, { left = 0, right = 1080 } = {}) {
  if (left >= right) return;
  g.save();
  g.beginPath();
  g.rect(left, 0, right - left, 1920);
  g.clip();
  layout.rows.forEach((row, i) => {
    drawRow(g, row);
    const x0 = Math.max(left, row.x0), x1 = Math.min(right, row.x1);
    if (x1 > x0) boxes.push({ id: layout.rows.length === 1 ? layout.id : `${layout.id}:${i + 1}`,
      text: row.text, x0, x1, y0: row.y0, y1: row.y1, clipped: x0 > row.x0 || x1 < row.x1 });
  });
  g.restore();
}

function reportLogo(g, boxes) {
  const report = (id, text, font, spacing, cx, y, baseline) => {
    g.font = font;
    g.letterSpacing = `${spacing}px`;
    g.textAlign = 'center';
    g.textBaseline = baseline;
    const m = g.measureText(text);
    boxes.push({ id, text, x0: cx - m.actualBoundingBoxLeft, x1: cx + m.actualBoundingBoxRight,
      y0: y - m.actualBoundingBoxAscent, y1: y + m.actualBoundingBoxDescent });
  };
  const label = 300 * 0.35;
  report('logo-plak', 'PLAK', `700 ${label * 0.3}px Cinzel`, label * 0.03, 540 + label * 0.015, 790 - label * 0.13, 'alphabetic');
  report('logo-arkasi', 'ARKASI', `700 ${label * 0.24}px Cinzel`, label * 0.02, 540 + label * 0.01, 790 + label * 0.13, 'top');
  report('logo-name', 'PLAK ARKASI', '600 74px Cinzel', 74 * 0.08, 540, 1230, 'top');
  report('logo-handle', '@plak.arkasi', `400 ${74 * 0.42}px Archivo`, 74 * 0.02, 540, 1230 + 74 * 1.35, 'top');
}

function film(g, schedule, timeline, header, number, family, panel) {
  const group = Map.groupBy(schedule.lines, line => line.card);
  const { layouts, sig, signature } = blockLayout(g, [...group.values()], header, number, family);
  const sentences = layouts.flat();
  const [x, y, w, h] = header.block;
  const dark = '#191719';

  return time => {
    const boxes = [];
    const frame = frameAt(schedule, timeline, time);
    const { t } = frame;
    if (frame.fade < 1) {
      g.fillStyle = panel.fill;
      g.fillRect(x, y, w, h);
      g.fillStyle = panel.ink;
      const active = sentences[frame.sceneIndex];
      if (t < active.t1) {
        const previous = sentences[frame.sceneIndex - 1];
        const progress = clamp((t - active.t0) / (active.wipe_t1 - active.t0));
        const boundary = x + w * progress;
        if (progress < 1 && previous?.t1 === active.t0) {
          visibleText(g, boxes, previous, { left: boundary, right: x + w });
        }
        visibleText(g, boxes, active, { left: x, right: boundary });
      }
      g.globalAlpha = 0.68;
      visibleText(g, boxes, { id: 'sig', text: signature, rows: [sig] });
      g.globalAlpha = 1;
    }
    if (frame.fade > 0) {
      g.globalAlpha = frame.fade;
      g.fillStyle = dark;
      g.fillRect(0, 0, 1080, 1920);
      g.globalAlpha = 1;
    }
    if (t >= schedule.fade.t1) {
      const beats = beatIndexAt(timeline, t) - beatIndexAt(timeline, schedule.fade.t1);
      const opacity = 1 - (1 - clamp(beats * 2)) ** 3;
      if (opacity > 0) {
        g.save();
        g.globalAlpha = opacity;
        drawRecord(g, 540, 790, 300, { t: beats });
        drawWordmark(g, 540, 1230, { size: 74 });
        g.restore();
        reportLogo(g, boxes);
      }
    }
    return boxes;
  };
}

function coverTitle(g, { ad, sanatci, yil }, family, panel) {
  const title = fitText(g, 'kapak-baslik', ad, family, { x0: 60, x1: 1020, y0: 290, y1: 550 }, { min: 60, max: 104 });
  const artist = fitText(g, 'kapak-sanatci', `${sanatci} · ${yil}`, family,
    { x0: 60, x1: 1020, y0: title.rows.at(-1).y1 + 20, y1: 672 }, { min: 32, max: 48, maxRows: 2 });
  return () => {
    const boxes = [];
    g.fillStyle = panel.fill;
    g.fillRect(40, title.rows[0].y0 - 16, 1000, artist.rows.at(-1).y1 - title.rows[0].y0 + 32);
    g.fillStyle = panel.ink;
    visibleText(g, boxes, title);
    visibleText(g, boxes, artist);
    return boxes;
  };
}

export async function kurBindirme({ cover = false } = {}) {
  const [schedule, timeline, style] = await Promise.all([
    loadSchedule(), readJSON('timeline.json'), readJSON('stil/secim.json'),
  ]);
  const family = style.yazi_tipi;
  await paFonts(family);
  const canvas = document.querySelector('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const g = canvas.getContext('2d');
  const panel = panelFor(style.palet);
  let draw;
  if (cover) {
    const { sarki } = await readJSON('bolum.json');
    draw = coverTitle(g, sarki, family, panel);
  } else {
    const [{ header }, { yayin_no }] = await Promise.all([readJSON('script/series.json'), readJSON('script/kunye.json')]);
    if (!Number.isInteger(yayin_no) || yayin_no < 1 || yayin_no > 999) throw new Error('PA yayın numarası 1–999 olmalı');
    draw = film(g, schedule, timeline, header, yayin_no, family, panel);
  }
  let t, boxes;
  window.DUR = schedule.dur;
  window.render = time => {
    g.reset();
    boxes = draw(time);
    t = time;
  };
  window.TEXTS = time => {
    if (time !== t) window.render(time);
    return boxes;
  };
  window.render(0);
  window.READY = true;
}
