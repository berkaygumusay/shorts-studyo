// OCR referansı için yalnız onaylı paletin zemini.
export const DEFAULT_PALETTE = { zemin: '#182338', murekkep: '#f5ecdd', vurgu: '#ffbd59' };

export function drawScene(g, { profile, palette }) {
  const { w, h } = profile.kare;
  g.fillStyle = palette.zemin;
  g.fillRect(0, 0, w, h);
}
