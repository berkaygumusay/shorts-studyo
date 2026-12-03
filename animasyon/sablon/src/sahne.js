// Placeholder scene. Replace this function with the episode's researched, code-drawn scene.
export const DEFAULT_PALETTE = { zemin: '#182338', murekkep: '#f5ecdd', vurgu: '#ffbd59' };

export function drawScene(g, { frame, profile, palette, style }) {
  const { kare: { w, h }, nesne_bandi: band } = profile;
  const height = band.y1 - band.y0;
  const shot = Math.floor(frame.t / 2);
  const composition = shot + frame.sceneIndex * 2;
  const local = frame.t - shot * 2;
  const drift = local * 0.13;
  g.fillStyle = palette.zemin;
  g.fillRect(0, 0, w, h);
  g.save();
  g.beginPath();
  g.rect(0, band.y0, w, height);
  g.clip();

  g.translate(w * 0.5, band.y0 + height * 0.5);
  g.rotate((shot % 2 ? -1 : 1) * (0.22 + (composition % 4) * 0.24 + local * 0.07));
  g.fillStyle = composition % 2 ? palette.murekkep : palette.vurgu;
  g.globalAlpha = 0.82;
  const offset = (-0.54 + drift) * height;
  g.fillRect(-w, offset, 2 * w, 0.48 * height);
  g.globalAlpha = 0.5;
  g.fillRect(-w, offset + 0.63 * height, 2 * w, 0.13 * height);
  g.restore();

  const x = w * (0.42 + 0.09 * (composition % 3) + local * 0.035);
  const y = band.y0 + height * (0.43 + 0.04 * Math.sin(frame.t));
  const radius = Math.min(w, height) * (0.21 + 0.013 * (composition % 3));
  g.save();
  g.translate(x, y);
  g.rotate((composition + 1) * 0.5 + frame.t * 0.17);
  g.fillStyle = palette.zemin;
  g.strokeStyle = palette.murekkep;
  g.lineWidth = 8;
  g.beginPath();
  const sides = 3 + composition % 5;
  for (let i = 0; i < sides; i++) {
    const angle = 2 * Math.PI * i / sides;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = palette.vurgu;
  g.fillRect(-radius * 0.4, -radius * 0.4, radius * 0.8, radius * 0.8);
  g.restore();
}
