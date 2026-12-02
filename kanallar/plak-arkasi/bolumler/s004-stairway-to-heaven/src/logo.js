// COPY of brand/logo/logo.js (2026-11-17, batch re-render v2) — the series logo (BRAND.md item 5). Keep in sync with the source; not edited here.
// logo.js · Plak Arkası mark: a vinyl record (round, so it survives the Instagram avatar crop) with a printed label.
// All drawing in Canvas 2D; no images.
export const P = {
  ground: '#121010',   // end-slot dark ground (default; films pass their own)
  paper:  '#efe6d2',   // avatar background, label ink
  vinyl:  '#161413',
  groove: 'rgba(255,240,220,0.055)',
  label:  '#c4472f',   // label red
  labelInk: '#f3ead8',
};
const NAME = 'PLAK ARKASI', HANDLE = '@plak.arkasi';

export function drawRecord(ctx, cx, cy, R, { t = 0, ls = 0.35 } = {}) {
  ctx.save();
  // disc
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = P.vinyl; ctx.fill();
  // grooves: fine rings, with two darker gaps between tracks
  ctx.lineWidth = Math.max(1, R / 300);
  for (let r = R * (ls + 0.03); r < R * 0.965; r += R / 95) {
    const gap = Math.abs(r - R * 0.58) < R * 0.012 || Math.abs(r - R * 0.79) < R * 0.012;
    ctx.strokeStyle = gap ? 'rgba(0,0,0,0.55)' : P.groove;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  }
  // sheen: two soft opposite wedges (light on the grooves), drifting slowly with t
  const g = ctx.createConicGradient(-0.9 + t * 0.12, cx, cy);
  const s = 'rgba(255,236,210,', z = s + '0)';
  [[0, z], [0.06, s + '0.13)'], [0.13, z], [0.5, z], [0.56, s + '0.09)'], [0.63, z], [1, z]].forEach(([o, c]) => g.addColorStop(o, c));
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.97, 0, Math.PI * 2); ctx.arc(cx, cy, R * (ls + 0.02), 0, Math.PI * 2, true);
  ctx.fillStyle = g; ctx.fill();
  // rim
  ctx.beginPath(); ctx.arc(cx, cy, R - ctx.lineWidth, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,240,220,0.18)'; ctx.lineWidth = Math.max(1.5, R / 160); ctx.stroke();
  // label
  const L = R * ls;
  ctx.beginPath(); ctx.arc(cx, cy, L, 0, Math.PI * 2); ctx.fillStyle = P.label; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, L * 0.93, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(243,234,216,0.55)'; ctx.lineWidth = Math.max(1, L / 90); ctx.stroke();
  ctx.fillStyle = P.labelInk;
  {
    // PLAK above the spindle hole, ARKASI below — reads at avatar size
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = `700 ${L * 0.3}px "Cinzel"`; ctx.letterSpacing = `${L * 0.03}px`;
    ctx.fillText('PLAK', cx + L * 0.015, cy - L * 0.13);
    ctx.font = `700 ${L * 0.24}px "Cinzel"`; ctx.letterSpacing = `${L * 0.02}px`;
    ctx.textBaseline = 'top'; ctx.fillText('ARKASI', cx + L * 0.01, cy + L * 0.13);
    ctx.letterSpacing = '0px';
    // thin rules either side of the hole
    ctx.fillRect(cx - L * 0.6, cy - L * 0.006, L * 0.5, Math.max(1, L * 0.014));
    ctx.fillRect(cx + L * 0.1, cy - L * 0.006, L * 0.5, Math.max(1, L * 0.014));
  }
  // spindle hole
  ctx.beginPath(); ctx.arc(cx, cy, Math.max(3, R * 0.022), 0, Math.PI * 2); ctx.fillStyle = '#0a0908'; ctx.fill();
  ctx.restore();
}

export function drawWordmark(ctx, cx, y, { size = 72, handle = true } = {}) {
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = P.paper;
  ctx.font = `600 ${size}px "Cinzel"`;
  ctx.letterSpacing = `${size * 0.08}px`; ctx.fillText(NAME, cx, y);
  if (handle) {
    ctx.letterSpacing = `${size * 0.02}px`; ctx.font = `400 ${size * 0.42}px "Archivo"`;
    ctx.fillStyle = 'rgba(239,230,210,0.62)'; ctx.fillText(HANDLE, cx, y + size * 1.35);
  }
  ctx.restore();
}
