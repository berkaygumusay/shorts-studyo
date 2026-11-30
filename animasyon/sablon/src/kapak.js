import { sigdir } from './metin.js';
import { drawText } from './yazi.js';

// The separate 3:4 crop uses the same scene with only the character's title over it.
export function drawCover(g, title, profile) {
  const bounds = profile.metin;
  const cropHeight = profile.kare.w * 4 / 3;
  const cropBottom = (profile.kare.h + cropHeight) / 2;
  const bottom = Math.min(cropBottom, bounds.y1) - 30;
  const width = bounds.x1 - bounds.x0;
  const block = sigdir(g, title, { width: width - 64, height: cropHeight / 3 },
    { weight: 900, maxPx: 120, minPx: 72 });
  const top = bottom - block.height;
  g.fillStyle = '#0b1019ec';
  g.fillRect(bounds.x0, top - 30, width, block.height + 60);
  return drawText(g, 'cover-title', block, (bounds.x0 + bounds.x1) / 2, top, '#f5ecdd');
}
