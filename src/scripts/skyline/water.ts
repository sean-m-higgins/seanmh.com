// The river sways, glints, and is thrown in arcs.
import type { Act, Picture, Point } from "./picture";

const TAU = Math.PI * 2, ICE = "#f2fbf8", TINT = "#6dbcc6", SUN = "#f3d9a0";
/** A fixed number from 0 to 1 for every n: the same water on every visit. */
const dice = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** Water running along an arc from its nozzle, drops falling off it, and the splash where it lands. */
export function spray(ctx: CanvasRenderingContext2D, arc: Point[], size: number, t: number, seed = 0) {
  const last = arc.length - 1, end = arc[last], start = arc[0], fall = Math.abs(end[0] - start[0]);
  const at = (u: number): Point => {
    const i = Math.min(last - 1, Math.floor(u * last)), f = u * last - i;
    return [arc[i][0] + (arc[i + 1][0] - arc[i][0]) * f, arc[i][1] + (arc[i + 1][1] - arc[i][1]) * f];
  };
  ctx.lineCap = "round";
  // strands in the jet, side by side; equal steps along x are equal times, so they fall as water falls
  for (let i = 0; i < 26; i++) {
    const u = (dice(i + seed) + t * (0.3 + dice(i + 60) * 0.08)) % 1, long = 0.05 + dice(i + 40) * 0.09;
    const a = at(u), b = at(Math.min(1, u + long)), c = at(Math.min(1, u + long / 2)), off = (dice(i + 50) - 0.5) * size * (0.8 + u * 3.4), light = i % 3 === 0;
    ctx.globalAlpha = Math.sin(Math.PI * u) ** 0.7 * (light ? 0.9 : 0.6);
    ctx.strokeStyle = light ? ICE : TINT;
    ctx.lineWidth = size * (0.25 + dice(i + 70) * 0.3 + u * 0.25);
    ctx.beginPath(), ctx.moveTo(a[0], a[1] + off), ctx.quadraticCurveTo(c[0], c[1] + off, b[0], b[1] + off), ctx.stroke();
  }
  // drops
  ctx.fillStyle = ICE;
  for (let i = 0; i < 14; i++) {
    const life = (t * 0.55 + dice(i + seed + 80)) % 1, u = 0.35 + dice(i + 90) * 0.5, [x, y] = at(Math.min(1, u + life * 0.12));
    ctx.globalAlpha = 0.8 * Math.sin(Math.PI * life);
    ctx.fillRect(x, y + size * 3 + life * life * fall * 0.16, size * 0.7, size * 2.2);
  }
  // rings, and a few drops thrown up
  ctx.strokeStyle = ICE;
  ctx.lineWidth = size * 0.6;
  for (let i = 0; i < 3; i++) {
    const life = (t * 0.32 + i / 3) % 1;
    ctx.globalAlpha = 0.6 * (1 - life) * Math.min(1, life * 6);
    ctx.beginPath(), ctx.ellipse(end[0], end[1], size * (5 + life * 24), size * (1.8 + life * 8.5), 0, 0, TAU), ctx.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const life = (t * 0.9 + dice(i + seed + 20)) % 1, side = dice(i + 30) * 2 - 1;
    ctx.globalAlpha = 0.9 * (1 - life);
    ctx.beginPath(), ctx.arc(end[0] + side * size * 16 * life, end[1] - size * 34 * life * (1 - life) - size, size * 0.8, 0, TAU), ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** The river itself. `plate` is the river layer cut to the canvas pixels from row `top` down. */
export function river({ data, ctx, k }: Picture, plate: ImageBitmap, top: number): Act {
  const [W, H] = data.size, { horizon } = data, half = data.river.length / 2, inset = 3 * k;
  // the outline of the water, a hair inside the quays, in canvas pixels
  const water = new Path2D();
  data.river.forEach(([x, y], i) => water.lineTo(x * k + (i < half ? inset : -inset), y * k + inset));
  water.lineTo(W * 2 * k, H * 2 * k), water.lineTo(-W * k, H * 2 * k);
  // slices that grow towards us; at each, how far it sways and its phase
  const slices: [y: number, h: number, sway: number, phase: number][] = [];
  for (let y = 0; y < plate.height; ) {
    const d = (y + top) / k - horizon, h = Math.min(plate.height - y, Math.max(1, Math.round(d * 0.0055 * k)));
    slices.push([y, h, d * 0.0008 * k, Math.log(d) * 230]);
    y += h;
  }
  const glints = Array.from({ length: 150 }, (_, i) => {
    const d = 260 + (H - horizon - 260) * dice(i + 200) ** 0.75;
    return { x: dice(i + 400) * W, y: horizon + d, w: d * (0.003 + dice(i + 600) * 0.004), h: d * 0.00055, sun: dice(i + 800) < 0.3, beat: 5 + dice(i + 900) * 7, start: dice(i + 1000) };
  });
  return (t) => {
    const wake = Math.min(1, t / 4); // it starts as calm as the still
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(plate, 0, top);
    ctx.clip(water);
    for (const [y, h, sway, phase] of slices) ctx.drawImage(plate, 0, y, plate.width, h, wake * sway * (Math.sin(phase - t * 1.3) + 0.6 * Math.sin(phase * 0.37 + t * 0.7)), y + top, plate.width, h);
    ctx.scale(k, k);
    for (const g of glints) {
      const life = (t / g.beat + g.start) % 1;
      if (life > 0.4) continue; // most of the time it is dark
      ctx.globalAlpha = 0.85 * wake * Math.sin((Math.PI * life) / 0.4) ** 2;
      ctx.fillStyle = g.sun ? SUN : ICE;
      ctx.beginPath(), ctx.ellipse(g.x, g.y, g.w, g.h, 0, 0, TAU), ctx.fill();
    }
    ctx.restore();
  };
}
