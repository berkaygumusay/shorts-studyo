export function drawScene(g, { frame, profile, palette, style }) {
  const { w, h } = profile.kare;
  const phase = (frame.bar - 1) * 4 + frame.beat - 1;
  const variant = Array.from(style.id ?? '').reduce((sum, letter) => sum + letter.codePointAt(0), 0);
  g.fillStyle = palette.zemin;
  g.fillRect(0, 0, w, h);
  g.save();
  g.beginPath();
  g.rect(0, 180, w, 1210);
  g.clip();

  const angle = phase * 0.18 + variant * 0.08;
  g.translate(w / 2, 770);
  g.rotate(angle);
  for (let stripe = -22; stripe <= 22; stripe++) {
    const x = stripe * 132 + (phase * 29) % 132;
    g.globalAlpha = 0.76 + 0.20 * Math.sin(stripe * 1.31 + phase * 0.27);
    g.fillStyle = stripe % 2 === 0 ? palette.murekkep : palette.vurgu;
    g.fillRect(x, -1550, 74, 3100);
  }
  g.restore();

  const cx = w / 2 + 170 * Math.sin(phase * 0.16);
  const cy = 765 + 124 * Math.cos(phase * 0.20);
  const radius = 246 + 38 * Math.sin(phase * 0.65);
  for (let ring = 8; ring > 0; ring--) {
    g.beginPath();
    g.arc(cx, cy, radius * ring / 8, 0, Math.PI * 2);
    g.fillStyle = ring === 1 ? palette.vurgu : ring % 2 === 0 ? palette.zemin : palette.murekkep;
    g.fill();
  }
}
