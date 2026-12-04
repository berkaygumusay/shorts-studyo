export function drawCover(g, { profile, palette, style }) {
  const { w, h } = profile.kare;
  g.fillStyle = palette.zemin;
  g.fillRect(0, 0, w, h);
  const offset = Array.from(style.id ?? '').reduce((sum, letter) => sum + letter.codePointAt(0), 0) % 80;
  g.fillStyle = palette.vurgu;
  for (let i = -2; i < 8; i++) {
    g.beginPath();
    g.moveTo(w / 2 + offset, 610);
    g.lineTo(i * 265, h);
    g.lineTo(i * 265 + 110, h);
    g.fill();
  }
  for (let ring = 8; ring >= 1; ring--) {
    g.beginPath();
    g.arc(w / 2 + offset, 1070, ring * 45, 0, Math.PI * 2);
    g.fillStyle = ring === 1 ? palette.vurgu : ring % 2 === 0 ? palette.zemin : palette.murekkep;
    g.fill();
  }
}
