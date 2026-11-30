// Shared text measurement keeps the pixels drawn and the reported boxes in sync.
const face = (weight, size) => `${weight} ${size}px Montserrat`;

function wrap(g, text, width) {
  const rows = [];
  let row = '';
  for (const word of text.trim().split(/\s+/u)) {
    const next = row ? `${row} ${word}` : word;
    if (g.measureText(next).width <= width) {
      row = next;
      continue;
    }
    if (row) rows.push(row);
    row = '';
    for (const letter of word) {
      if (row && g.measureText(row + letter).width > width) {
        rows.push(row);
        row = '';
      }
      row += letter;
    }
  }
  if (row) rows.push(row);
  return rows;
}

export function fit(g, text, { weight, max, min, width, height }) {
  for (let size = max; size >= min; size--) {
    g.font = face(weight, size);
    const rows = wrap(g, text, width);
    const lineHeight = Math.ceil(size * 1.18);
    if (rows.length && rows.length * lineHeight <= height) {
      return { rows, lineHeight, height: rows.length * lineHeight, font: g.font };
    }
  }
  throw new Error(`Text does not fit: ${text}`);
}

export function drawText(g, id, block, center, top, color) {
  g.save();
  g.font = block.font;
  g.letterSpacing = `${block.letterSpacing ?? 0}px`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [index, row] of block.rows.entries()) {
    const y = top + (index + 0.5) * block.lineHeight;
    g.fillText(row, center, y);
    const ink = g.measureText(row);
    x0 = Math.min(x0, center - ink.actualBoundingBoxLeft);
    x1 = Math.max(x1, center + ink.actualBoundingBoxRight);
    y0 = Math.min(y0, y - ink.actualBoundingBoxAscent);
    y1 = Math.max(y1, y + ink.actualBoundingBoxDescent);
  }
  g.restore();
  return { id, x0, y0, x1, y1 };
}
