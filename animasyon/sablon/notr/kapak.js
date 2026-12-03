import { DEFAULT_PALETTE } from './sahne.js';

export function drawCover(g, _title, profile) {
  const { w, h } = profile.kare;
  g.fillStyle = DEFAULT_PALETTE.zemin;
  g.fillRect(0, 0, w, h);
}
