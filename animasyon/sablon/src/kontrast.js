const DARK = '#0b1019';
const CREAM = '#f5ecdd';
const rgb = hex => hex.slice(1).match(/../g).map(byte => parseInt(byte, 16));

function luminance(channels) {
  const linear = channels.map(byte => {
    const c = byte / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

export function okunurPanel(requested, minAlpha) {
  const ink = /^#[a-f0-9]{6}$/i.test(requested) ? requested : CREAM;
  const foreground = luminance(rgb(ink));
  const base = rgb(DARK);
  // Every RGB scene pixel is bounded by white. Round up the maximum background
  // channels to account for quantization in the premultiplied canvas.
  for (let alpha = minAlpha; alpha <= 255; alpha++) {
    const worst = base.map(byte => Math.ceil((byte * alpha + 255 * (255 - alpha)) / 255));
    if ((foreground + 0.05) / (luminance(worst) + 0.05) >= 7) {
      return { ink, fill: DARK + alpha.toString(16).padStart(2, '0') };
    }
  }
  if ((luminance(rgb(CREAM)) + 0.05) / (foreground + 0.05) >= 7) {
    return { ink, fill: `${CREAM}ff` };
  }
  const alpha = Math.max(minAlpha, 0xe8);
  return { ink: CREAM, fill: DARK + alpha.toString(16).padStart(2, '0') };
}
