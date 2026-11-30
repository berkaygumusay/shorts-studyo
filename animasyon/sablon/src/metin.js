import { drawText, fit } from './yazi.js';

// One sentence at a time, anchored to the bottom of the profile's text area.
export function layoutNarration(g, lines, bounds) {
  const margin = 26;
  const width = bounds.x1 - bounds.x0;
  const height = (bounds.y1 - bounds.y0) / 3;
  return new Map(lines.map(({ id, text }) => [id, fit(g, text, {
    weight: 700, max: 64, min: 54, width: width - 2 * margin, height,
  })]));
}

export function drawNarration(g, id, block, bounds, palette) {
  const margin = 26;
  const top = bounds.y1 - margin - block.height;
  g.save();
  g.fillStyle = '#0b1019e8';
  g.fillRect(bounds.x0, top - margin, bounds.x1 - bounds.x0, block.height + 2 * margin);
  g.fillStyle = palette.vurgu;
  g.fillRect(bounds.x0, top - margin, 6, block.height + 2 * margin);
  const box = drawText(g, `narration-${id}`, block, (bounds.x0 + bounds.x1) / 2, top, palette.murekkep);
  g.restore();
  return box;
}
