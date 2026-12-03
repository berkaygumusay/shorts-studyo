import { readJSON } from './zaman.js';

const DEFAULT_PALETTE = { zemin: '#182338', murekkep: '#f5ecdd', vurgu: '#ffbd59' };

function freezeTree(value) {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freezeTree(child);
    Object.freeze(value);
  }
  return value;
}

export const frozenCopy = value => freezeTree(structuredClone(value));

export async function sahneGirdileri(defaultPalette = DEFAULT_PALETTE) {
  const [{ profil }, style] = await Promise.all([
    readJSON('script/kanal.json'), readJSON('stil/secim.json', { optional: true }),
  ]);
  document.documentElement.lang = profil.dil;
  await document.fonts.load('900 64px Montserrat');
  await document.fonts.ready;
  return frozenCopy({ profile: profil, palette: style?.palet ?? defaultPalette, style });
}

export function opakTuval({ kare: { w, h } }, draw) {
  const canvas = document.querySelector('canvas');
  canvas.width = w;
  canvas.height = h;
  const visible = canvas.getContext('2d', { alpha: false });
  const offscreen = new OffscreenCanvas(w, h);
  const context = offscreen.getContext('2d', { alpha: false });
  return time => {
    if (offscreen.width !== w) offscreen.width = w;
    if (offscreen.height !== h) offscreen.height = h;
    if (typeof context.reset === 'function') context.reset();
    else offscreen.width = w;  // Reset clips and the save stack as well as the bitmap.
    draw(context, time);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    visible.reset();
    visible.drawImage(offscreen, 0, 0);
  };
}
