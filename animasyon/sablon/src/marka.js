import { drawText, fit } from './yazi.js';

export const END_GROUND = '#0b1019';
const lerp = (a, b, u) => a + (b - a) * u;

export async function loadLogo(source) {
  if (!source) return null;
  const image = new Image();
  if (source.trimStart().startsWith('<svg')) {
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  } else {
    const base = new URL('.', document.baseURI);
    const url = new URL(source, base);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || !url.pathname.endsWith('.svg')) {
      throw new Error('logo_svg must be an episode-local SVG');
    }
    image.src = url.href;
  }
  await image.decode();
  return image;
}

export function drawProgram(g, label, frame, bounds, frameWidth = 1080) {
  const u = frame.programProgress;
  const scale = frameWidth / 1080;
  const minInkHeight = lerp(44, 36, u) * scale;
  const padding = lerp(20, 12, u) * scale;
  const verticalPadding = lerp(10, 6, u) * scale;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = '0px';
  let size = minInkHeight;
  g.font = `800 ${size}px Montserrat`;
  let ink = g.measureText(label);
  let inkHeight = ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent;
  while (inkHeight > 0 && inkHeight < minInkHeight) {
    size = Math.max(size + 0.5, size * minInkHeight / inkHeight);
    g.font = `800 ${size}px Montserrat`;
    ink = g.measureText(label);
    inkHeight = ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent;
  }
  const height = inkHeight + 2 * verticalPadding;
  const limit = bounds.x1 - bounds.x0 - 2 * padding;
  const textWidth = Math.min(limit, ink.width);
  const width = textWidth + 2 * padding;
  const left = lerp((bounds.x0 + bounds.x1 - width) / 2, bounds.x0, u);
  const top = bounds.y0;
  const x = left + width / 2;
  const y = top + verticalPadding + ink.actualBoundingBoxAscent;
  g.fillStyle = '#f5ecdd';
  g.fillRect(left, top, width, height);
  g.fillStyle = END_GROUND;
  g.fillText(label, x, y, textWidth);
  const xScale = Math.min(1, textWidth / (ink.width || 1));
  const box = { id: 'prog', x0: x - ink.actualBoundingBoxLeft * xScale, y0: y - ink.actualBoundingBoxAscent,
    x1: x + ink.actualBoundingBoxRight * xScale, y1: y + ink.actualBoundingBoxDescent };
  g.restore();
  return box;
}

export function layoutCredit(g, channel) {
  const bounds = channel.profil.metin;
  const width = bounds.x1 - bounds.x0 - 52;
  const height = (bounds.y1 - bounds.y0) / 6;
  return {
    wordmark: fit(g, channel.kapanis_kunyesi.toLocaleUpperCase(channel.profil.dil),
      { weight: 900, max: 75, min: 54, width, height }),
    program: fit(g, channel.program_adi.toLocaleUpperCase(channel.profil.dil),
      { weight: 700, max: 32, min: 24, width, height }),
  };
}

export function drawCredit(g, credit, frame, bounds, palette, logo) {
  const center = (bounds.x0 + bounds.x1) / 2;
  const total = 132 + credit.wordmark.height + credit.program.height;
  const top = (bounds.y0 + bounds.y1 - total) / 2;
  g.save();
  g.globalAlpha = frame.creditOpacity;
  if (logo) {
    const scale = Math.min(128 / logo.naturalWidth, 72 / logo.naturalHeight);
    const w = logo.naturalWidth * scale;
    const h = logo.naturalHeight * scale;
    g.drawImage(logo, center - w / 2, top + (72 - h) / 2, w, h);
  } else {
    g.fillStyle = palette.vurgu;
    [116, 81, 46].forEach((w, i) => g.fillRect(center - w / 2, top + 22 * i, w, 12));
  }
  const wordmark = drawText(g, 'kunye', credit.wordmark, center, top + 104, '#f5ecdd');
  const program = drawText(g, 'kunye-program', credit.program, center,
    top + 132 + credit.wordmark.height, '#f5ecdd');
  g.restore();
  return [wordmark, program];
}
