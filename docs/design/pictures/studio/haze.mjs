// The glow of the lamp in the air: added over a finished picture, brightest around the shade.
/** `at`: fractions of the screen; `color`: what is added at the centre, 0..255; `r`: size, in widths. */
export function haze(rgba, W, H, { at = [0.16, 0.24], r = 0.26, color = [44, 32, 8] } = {}) {
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) { const dx = x / W - at[0], dy = ((y / H - at[1]) * H) / W, g = Math.exp(-(dx * dx + dy * dy) / (r * r)); if (g < 0.004) continue; const n = ((x * 7919 + y * 104729) % 97) / 97 - 0.5; for (let c = 0; c < 3; c++) rgba[o + c] = Math.max(0, Math.min(255, Math.round(rgba[o + c] + color[c] * g * (1 - rgba[o + c] / 255) + n * 0.8))); }
  return rgba;
}
