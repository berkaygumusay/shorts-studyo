// The placeholder cover reprises the opening composition. The overlay draws the title.
export function drawCover(g, { profile, palette, style }) {
  const { kare: { w, h }, nesne_bandi: band } = profile;
  const height = band.y1 - band.y0;
  g.fillStyle = palette.zemin;
  g.fillRect(0, 0, w, h);
  g.save();
  g.beginPath();
  g.rect(0, band.y0, w, height);
  g.clip();
  g.translate(w * 0.5, band.y0 + height * 0.5);
  g.rotate(0.227);
  g.fillStyle = palette.vurgu;
  g.globalAlpha = 0.82;
  g.fillRect(-w, -0.527 * height, 2 * w, 0.48 * height);
  g.globalAlpha = 0.5;
  g.fillRect(-w, 0.103 * height, 2 * w, 0.13 * height);
  g.restore();

  const radius = Math.min(w, height) * 0.21;
  g.save();
  g.translate(w * 0.4235, band.y0 + height * (0.43 + 0.04 * Math.sin(0.1)));
  g.rotate(0.517);
  g.fillStyle = palette.zemin;
  g.strokeStyle = palette.murekkep;
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(radius, 0);
  g.lineTo(-radius / 2, radius * Math.sqrt(3) / 2);
  g.lineTo(-radius / 2, -radius * Math.sqrt(3) / 2);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = palette.vurgu;
  g.fillRect(-radius * 0.4, -radius * 0.4, radius * 0.8, radius * 0.8);
  g.restore();
}
