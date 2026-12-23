// Cars that are drawn at a few places along their way; in between, the nearest picture is stretched to fit.
import type { Picture } from "./picture";

/** Returns draw(s, kind): the car at s metres along its way. Beyond either end nothing is drawn. */
export function strip({ data, images, ctx, k }: Picture, name: "train2" | "traffic", way: string) {
  const { sheet, pictures, ways } = data[name], { first, kinds, path } = ways[way], r = images[name].width / sheet[0];
  const step = path[1][0] - path[0][0];
  const middle = ([, place, a, b, c, d, e, f]: (typeof path)[0]) => {
    const [x, y, w, h] = pictures[first + place * kinds], u = x + w / 2, v = y + h / 2;
    return [a * u + c * v + e, b * u + d * v + f];
  };
  return (s: number, kind: number) => {
    const at = (s - path[0][0]) / step, i = Math.floor(at), t = at - i;
    if (i < 0 || i >= path.length - 1) return;
    const p = path[i], q = path[i + 1], near = t < 0.5 ? p : q;
    const m = near.slice(2);
    if (p[1] === q[1]) for (let j = 0; j < 6; j++) m[j] = p[j + 2] + (q[j + 2] - p[j + 2]) * t;
    else {
      // two different pictures: take the nearer one and slide it to where the middle of the car must be
      const a = middle(p), b = middle(q), c = near === p ? a : b;
      for (const j of [0, 1]) m[4 + j] += a[j] + (b[j] - a[j]) * t - c[j];
    }
    const [x, y, w, h, sx, sy] = pictures[first + near[1] * kinds + kind];
    ctx.setTransform(k * m[0], k * m[1], k * m[2], k * m[3], k * m[4], k * m[5]);
    ctx.drawImage(images[name], sx * r, sy * r, w * r, h * r, x, y, w, h);
    ctx.setTransform(k, 0, 0, k, 0, 0);
  };
}
