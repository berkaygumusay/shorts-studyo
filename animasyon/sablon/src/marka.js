import { drawText, fit } from './yazi.js';
import { clamp, loadSchedule, readJSON } from './zaman.js';
import { makeSchedule } from './plan.mjs';

const DEFAULT_END_GROUND = '#0b1019';
export let END_GROUND = DEFAULT_END_GROUND;
const lerp = (a, b, u) => a + (b - a) * u;
let creditSchedule;

export async function loadLogo(source) {
  // main awaits this hook before laying out the credit. Style previews may have no lines.json yet.
  creditSchedule = await loadSchedule(true) ?? { narration: await readJSON('script/narration.json') };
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
  g.fillStyle = DEFAULT_END_GROUND;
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
  const brand = channel.marka_paleti;
  END_GROUND = brand?.zemin ?? DEFAULT_END_GROUND;
  return {
    brand,
    fade: brand ? creditSchedule.fade ?? makeSchedule(creditSchedule.narration, channel.profil, null, null).fade : null,
    wordmark: fit(g, channel.kapanis_kunyesi.toLocaleUpperCase(channel.profil.dil),
      { weight: 900, max: brand ? 56 : 75, min: 54, width, height }),
    program: fit(g, channel.program_adi.toLocaleUpperCase(channel.profil.dil),
      { weight: 700, max: brand ? 30 : 32, min: 24, width, height }),
  };
}

export function kivilcimDurumu(t, fade) {
  const stop = fade.t1 + 1.2;
  return {
    ilerleme: t >= stop ? 1 : clamp((t - fade.t1) / 1.2),
    olcek: 1 + 0.1 * Math.sin(2 * Math.PI * 6 * Math.max(0, t - stop)),
    gorunur: t >= fade.t1,
  };
}

const BID_WIDTH = 520;
const BID_BOTTOM = 228;
const MARK_TOP = -94;
const MARK_RIGHT = 540;
const FUSE = [[482, 23], [544, -23], [507, -78], [452, -63]];
const STOP_PARAMETER = 0.055; // This point on the curve is about 12 px from the D.

function drawBidLetters(g) {
  g.beginPath();
  g.moveTo(12, 0);
  g.lineTo(122, 0);
  g.bezierCurveTo(209, 0, 214, 75, 168, 104);
  g.bezierCurveTo(229, 133, 216, BID_BOTTOM, 122, BID_BOTTOM);
  g.lineTo(12, BID_BOTTOM);
  g.quadraticCurveTo(0, BID_BOTTOM, 0, 216);
  g.lineTo(0, 12);
  g.quadraticCurveTo(0, 0, 12, 0);
  g.closePath();
  for (const [top, bottom, right] of [[49, 82, 105], [126, 162, 111]]) {
    g.moveTo(69, top);
    g.lineTo(right, top);
    g.bezierCurveTo(right + 23, top, right + 23, bottom, right, bottom);
    g.lineTo(69, bottom);
    g.closePath();
  }

  g.roundRect(217, 0, 77, BID_BOTTOM, 4);

  g.moveTo(328, 0);
  g.lineTo(414, 0);
  g.bezierCurveTo(482, 0, BID_WIDTH, 45, BID_WIDTH, 114);
  g.bezierCurveTo(BID_WIDTH, 181, 482, BID_BOTTOM, 414, BID_BOTTOM);
  g.lineTo(328, BID_BOTTOM);
  g.quadraticCurveTo(314, BID_BOTTOM, 314, 214);
  g.lineTo(314, 14);
  g.quadraticCurveTo(314, 0, 328, 0);
  g.closePath();
  g.moveTo(380, 65);
  g.lineTo(402, 65);
  g.bezierCurveTo(462, 65, 462, 158, 402, 158);
  g.lineTo(380, 158);
  g.closePath();
  g.fill('evenodd');
}

function drawFuse(g, palette, { ilerleme, olcek, gorunur }) {
  if (!gorunur) return;
  // Split the cubic at the spark and draw only its unburned prefix.
  const u = lerp(1, STOP_PARAMETER, ilerleme);
  const mix = (a, b) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  const [start, first, second, tip] = FUSE;
  const a = mix(start, first);
  const b = mix(first, second);
  const c = mix(second, tip);
  const d = mix(a, b);
  const [x, y] = mix(d, mix(b, c));
  g.strokeStyle = palette.krem;
  g.lineCap = 'round';
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(...start);
  g.bezierCurveTo(...a, ...d, x, y);
  g.stroke();

  g.fillStyle = palette.kivilcim;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const angle = (i - 4) * Math.PI / 8;
    const radius = (i % 2 ? 11 : 30) * olcek;
    g.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  g.closePath();
  g.fill();
}

export function drawCredit(g, credit, frame, bounds, palette, logo) {
  const center = (bounds.x0 + bounds.x1) / 2;
  const markGap = credit.brand ? 26 : 32;
  const textGap = credit.brand ? 10 : 28;
  const textHeight = markGap + credit.wordmark.height + textGap + credit.program.height;
  const markScale = Math.min(1, (bounds.x1 - bounds.x0 - 52) / MARK_RIGHT,
    (bounds.y1 - bounds.y0 - textHeight) / (BID_BOTTOM - MARK_TOP));
  const markHeight = credit.brand && !logo ? (BID_BOTTOM - MARK_TOP) * markScale : 72;
  const total = markHeight + textHeight;
  const top = (bounds.y0 + bounds.y1 - total) / 2;
  const boxes = [];
  g.save();
  g.globalAlpha = frame.creditOpacity;
  if (logo) {
    const scale = Math.min(128 / logo.naturalWidth, 72 / logo.naturalHeight);
    const w = logo.naturalWidth * scale;
    const h = logo.naturalHeight * scale;
    const x = center - w / 2;
    const y = top + (72 - h) / 2;
    g.drawImage(logo, x, y, w, h);
    if (credit.brand) boxes.push({ id: 'kunye-isaret', x0: x, y0: y, x1: x + w, y1: y + h });
  } else if (credit.brand) {
    const x = center - BID_WIDTH * markScale / 2;
    g.save();
    g.translate(x, top - MARK_TOP * markScale);
    g.scale(markScale, markScale);
    g.fillStyle = credit.brand.krem;
    drawBidLetters(g);
    drawFuse(g, credit.brand, kivilcimDurumu(frame.t, credit.fade));
    g.restore();
    boxes.push({ id: 'kunye-isaret', x0: x, y0: top, x1: x + MARK_RIGHT * markScale, y1: top + markHeight });
  } else {
    g.fillStyle = palette.vurgu;
    [116, 81, 46].forEach((w, i) => g.fillRect(center - w / 2, top + 22 * i, w, 12));
  }
  const cream = credit.brand?.krem ?? '#f5ecdd';
  const wordmarkTop = top + markHeight + markGap;
  boxes.push(drawText(g, 'kunye', credit.wordmark, center, wordmarkTop, cream));
  if (credit.brand) g.globalAlpha *= 0.7;
  boxes.push(drawText(g, 'kunye-program', credit.program, center,
    wordmarkTop + credit.wordmark.height + textGap, cream));
  g.restore();
  return boxes;
}
