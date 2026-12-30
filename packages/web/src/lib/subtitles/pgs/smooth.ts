interface Taps {
  from: number;
  weights: Float32Array;
}

/** Mitchell's cubic: soft enough to round the hard edges discs draw letters with. */
function mitchell(x: number): number {
  const t = Math.abs(x);
  if (t < 1) return (7 * t * t * t - 12 * t * t + 16 / 3) / 6;
  if (t < 2) return ((-7 / 3) * t * t * t + 12 * t * t - 20 * t + 32 / 3) / 6;
  return 0;
}

function tapsOf(from: number, to: number): Taps[] {
  const step = from / to;
  // Shrinking, each pixel takes in all those it stands for.
  const wide = Math.max(1, step);
  return Array.from({ length: to }, (_, i) => {
    const centre = (i + 0.5) * step - 0.5;
    const first = Math.max(0, Math.ceil(centre - 2 * wide));
    const last = Math.min(from - 1, Math.floor(centre + 2 * wide));
    const weights = new Float32Array(last - first + 1);
    let sum = 0;
    for (let k = 0; k < weights.length; k++)
      sum += weights[k] = mitchell((first + k - centre) / wide);
    for (let k = 0; k < weights.length; k++) weights[k] /= sum;
    return { from: first, weights };
  });
}

/** `source` at another size, smoothly. Colours count by their opacity, so clear pixels don't darken the edges. */
export function smoothed(
  source: ImageData,
  width: number,
  height: number
): ImageData {
  const { data } = source;
  const across = tapsOf(source.width, width);
  const down = tapsOf(source.height, height);
  const rows = new Float32Array(width * source.height * 4);
  for (let y = 0, at = 0; y < source.height; y++)
    for (let x = 0; x < width; x++, at += 4) {
      const { from, weights } = across[x];
      let p = (y * source.width + from) * 4;
      for (let k = 0; k < weights.length; k++, p += 4) {
        const alpha = data[p + 3] * weights[k];
        if (!alpha) continue;
        rows[at] += data[p] * alpha;
        rows[at + 1] += data[p + 1] * alpha;
        rows[at + 2] += data[p + 2] * alpha;
        rows[at + 3] += alpha;
      }
    }
  const out = new ImageData(width, height);
  for (let y = 0, at = 0; y < height; y++) {
    const { from, weights } = down[y];
    for (let x = 0; x < width; x++, at += 4) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;
      let p = (from * width + x) * 4;
      for (let k = 0; k < weights.length; k++, p += width * 4) {
        const weight = weights[k];
        red += rows[p] * weight;
        green += rows[p + 1] * weight;
        blue += rows[p + 2] * weight;
        alpha += rows[p + 3] * weight;
      }
      if (alpha <= 0) continue;
      out.data[at] = red / alpha;
      out.data[at + 1] = green / alpha;
      out.data[at + 2] = blue / alpha;
      out.data[at + 3] = alpha;
    }
  }
  return out;
}
