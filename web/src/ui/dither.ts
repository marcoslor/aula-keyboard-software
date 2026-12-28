/** Dither: a shade as so many cells in 64, in an order that spreads them evenly. The background's shader does the same. */

export function bayer(x: number, y: number): number {
  let v = 0;
  for (let i = 0; i < 3; i++) {
    const [a, b] = [(x >> i) & 1, (y >> i) & 1];
    v = v * 4 + ((a ^ b) * 2 + b);
  }
  return (v + 0.5) / 64;
}

/** A pattern to use as a mask, as wide and tall as given in cells. `shade` is 0–1 for each. */
function mask(w: number, h: number, shade: (x: number, y: number) => number): string {
  let d = '';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (shade(x, y) <= bayer(x, y)) continue;
      const from = x;
      while (x + 1 < w && shade(x + 1, y) > bayer(x + 1, y)) x++;
      d += `M${from} ${y}h${x + 1 - from}v1h${from - x - 1}z`;
    }
  }
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges"><path d="${d}"/></svg>`)}")`;
}

/** CSS pixels to a cell: fine enough to be a shade before it's a pattern. */
export const CELL = 2;
/** Solid on top and gone at the bottom, or the other way around. */
export const fadeDown = mask(8, 14, (_, y) => 1 - (y + 0.5) / 14);
export const fadeUp = mask(8, 14, (_, y) => (y + 0.5) / 14);
/** Solid on the left and gone on the right. */
export const fadeAcross = mask(48, 8, (x) => 1 - (x + 0.5) / 48);
