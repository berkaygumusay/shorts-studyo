import { drawText } from './yazi.js';

function wrapWords(words, width, measure) {
  const rows = [];
  let row = '';
  for (const word of words) {
    if (measure(word) > width) return null;
    const next = row ? `${row} ${word}` : word;
    if (row && measure(next) > width) {
      rows.push(row);
      row = word;
    } else {
      row = next;
    }
  }
  rows.push(row);
  return rows;
}

export function sigdir(ctx, metin, { width, height }, {
  maxPx, minPx, weight = 700, measure = (text) => {
    const ink = ctx.measureText(text);
    return Math.max(ink.width, 2 * Math.max(ink.actualBoundingBoxLeft, ink.actualBoundingBoxRight));
  },
}) {
  const text = metin.trim();
  if (!text) throw new Error('Text is empty');
  const words = text.split(/\s+/u);
  function layout(size, letterSpacing) {
    const font = `${weight} ${size}px Montserrat`;
    const lineHeight = Math.ceil(size * 1.18);
    ctx.font = font;
    ctx.letterSpacing = `${letterSpacing}px`;
    const rows = wrapWords(words, width, (row) => measure(row, size, letterSpacing));
    if (rows && rows.length * lineHeight <= height) {
      return { rows, size, letterSpacing, lineHeight, height: rows.length * lineHeight, font };
    }
    return null;
  }
  ctx.save?.();
  ctx.textAlign = 'center';
  try {
    for (let size = maxPx; size >= minPx; size--) {
      const block = layout(size, 0);
      if (block) return block;
    }
    for (let spacing = -0.5; spacing >= -minPx; spacing -= 0.5) {
      const block = layout(minPx, spacing);
      if (block) return block;
    }
    throw new Error(`Text does not fit: ${metin}`);
  } finally {
    ctx.restore?.();
  }
}

// One sentence at a time, anchored to the bottom of the profile's text area.
export function layoutNarration(g, lines, bounds) {
  const margin = 26;
  const width = bounds.x1 - bounds.x0;
  const height = (bounds.y1 - bounds.y0) / 3;
  return new Map(lines.map(({ id, text }) => [id, sigdir(g, text, { width: width - 2 * margin, height },
    { maxPx: 64, minPx: 54 })]));
}

export function drawNarration(g, id, block, bounds, palette, panel = { fill: '#0b1019e8', ink: palette.murekkep }) {
  const margin = 26;
  const top = bounds.y1 - margin - block.height;
  g.save();
  g.fillStyle = panel.fill;
  g.fillRect(bounds.x0, top - margin, bounds.x1 - bounds.x0, block.height + 2 * margin);
  g.fillStyle = palette.vurgu;
  g.fillRect(bounds.x0, top - margin, 6, block.height + 2 * margin);
  const box = drawText(g, `narration-${id}`, block, (bounds.x0 + bounds.x1) / 2, top, panel.ink);
  g.restore();
  return box;
}
