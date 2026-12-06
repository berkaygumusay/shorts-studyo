// Comment card: in the last seconds of the final line, a small glass pill with a speech bubble
// sits just above the caption and asks viewers to answer the closing question in the comments.
import { clamp, easeInOut } from './zaman.js';
import { fit, drawText } from './yazi.js';

export const YORUM_SN = 2;
const METIN = { en: 'Comment your answer', tr: 'Cevabını yorumlara yaz' };
const MARGIN = 26;
const GAP = 22;
const PAD_X = 28;
const PAD_Y = 16;
const ICON = 64;

// Opacity of the card at time t: fades in over 0.3 s, starting YORUM_SN before the last line ends.
export function yorumOpaklik(lines, t) {
  const last = lines[lines.length - 1];
  if (!last || t >= last.t1) return 0;
  const start = Math.max(last.t0, last.t1 - YORUM_SN);
  return easeInOut(clamp((t - start) / 0.3));
}

export function yorumMetni(dil, ozel) {
  return ozel ?? METIN[dil] ?? METIN.en;
}

// Lay the card out once: its text block and the pill's width. Height depends only on the font.
export function layoutYorum(g, text, bounds) {
  const width = bounds.x1 - bounds.x0 - 2 * PAD_X - ICON - 18;
  const block = fit(g, text, { weight: 800, max: 44, min: 34, width, height: 60 });
  g.save();
  g.font = block.font;
  const textWidth = Math.max(...block.rows.map((row) => g.measureText(row).width));
  g.restore();
  const pillWidth = Math.min(bounds.x1 - bounds.x0, textWidth + ICON + 18 + 2 * PAD_X);
  const pillHeight = Math.max(ICON, block.height) + 2 * PAD_Y;
  return { text, block, textWidth, pillWidth, pillHeight };
}

// captionTop: the top edge of the caption's text block (the panel starts MARGIN above it).
export function yorumKonumu(layout, bounds, captionTop, t = 0) {
  const bob = 4 * Math.sin(t * 5);
  const bottom = captionTop - MARGIN - GAP + bob;
  const top = bottom - layout.pillHeight;
  const left = (bounds.x0 + bounds.x1 - layout.pillWidth) / 2;
  return { left, top, right: left + layout.pillWidth, bottom };
}

function bubble(g, x, y, s, fill, ink) {
  g.save();
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, s, s * 0.74, s * 0.2);
  g.moveTo(x + s * 0.22, y + s * 0.7);
  g.lineTo(x + s * 0.16, y + s * 0.98);
  g.lineTo(x + s * 0.46, y + s * 0.72);
  g.fill();
  g.fillStyle = ink;
  for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + s * (0.28 + k * 0.22), y + s * 0.37, s * 0.07, 0, Math.PI * 2); g.fill(); }
  g.restore();
}

export function drawYorum(g, layout, bounds, captionTop, palette, opacity, t) {
  const box = yorumKonumu(layout, bounds, captionTop, t);
  g.save();
  g.globalAlpha = opacity;
  g.fillStyle = '#0b1019ee';
  g.beginPath();
  g.roundRect(box.left, box.top, layout.pillWidth, layout.pillHeight, layout.pillHeight / 2);
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = palette.vurgu;
  g.stroke();
  const iconX = box.left + PAD_X;
  bubble(g, iconX, box.top + (layout.pillHeight - ICON * 0.98) / 2, ICON, palette.vurgu, '#0b1019');
  const textCenter = iconX + ICON + 18 + layout.textWidth / 2;
  const textTop = box.top + (layout.pillHeight - layout.block.height) / 2;
  const ink = drawText(g, 'yorum', layout.block, textCenter, textTop, palette.murekkep);
  g.restore();
  return ink;
}
