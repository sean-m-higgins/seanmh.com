// The light goes down, windows, market bulbs, street lamps and trains light up one by one, and much later the day
// comes back. All of it is one sheet of light that is multiplied over the picture: the colour of the dusk, with holes in
// it wherever something shines and keeps the colour it has in the still.
import { boats } from "./boats";
import type { Act, Picture } from "./picture";
import { firstTrain, secondTrain } from "./trains";

/** Seconds: how long the day of the still lasts at first, the way down, the night, the way up, and every later day. */
const FIRST = 62, DOWN = 85, NIGHT = 80, UP = 85, DAY = 95;
export const NIGHTFALL = FIRST + DOWN;
// what the dusk leaves of red, green and blue on the way down to the horizon, and from there to the bottom of the
// picture: the sky is deepest at the top, where the tower or the header covers its edge; a little warmth lingers over the lake
const SKY: [at: number, color: number[]][] = [[0, [150, 177, 204]], [0.3, [168, 192, 212]], [0.78, [146, 172, 196]], [1, [190, 176, 178]]];
const CITY: [at: number, color: number[]][] = [[0.14, [138, 163, 185]], [0.56, [120, 157, 178]], [1, [110, 149, 171]]];
const LAMP = "255, 226, 178", PANE = "255, 238, 206";
const FINE = 0.5; // the sheet has half the pixels of the picture each way: light has soft edges

const ease = (u: number) => u * u * (3 - 2 * u), clamp = (u: number) => Math.max(0, Math.min(1, u));
/** A fixed number from 0 to 1 for every n. */
const dice = (n: number) => { const s = Math.sin(n * 91.7 + 4.1) * 43758.5453; return s - Math.floor(s); };
/** How dark it is, from 0 to 1. */
export function darkness(t: number) {
  const s = (t + DAY - FIRST) % (DAY + DOWN + NIGHT + UP) - DAY;
  return s < 0 ? 0 : s < DOWN ? ease(s / DOWN) : s < DOWN + NIGHT ? 1 : ease(1 - (s - DOWN - NIGHT) / UP);
}

/** The picture of something that moves, with nothing left of it but its lit windows, in one colour. box: x, y, w, h as parts of it.
 * blue: the yellow of a roof has less of it than a lit window. */
function windows(image: ImageBitmap, [bx, by, bw, bh] = [0, 0, 1, 1], blue = 92) {
  const c = new OffscreenCanvas(image.width, image.height), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  const all = g.getImageData(0, 0, c.width, c.height), d = all.data;
  for (let i = 0; i < d.length; i += 4) {
    const x = (i / 4) % c.width / c.width, y = Math.floor(i / 4 / c.width) / c.height, r = d[i], b = d[i + 2];
    const lit = r > 205 && r - b > 48 && b > blue && x >= bx && x < bx + bw && y >= by && y < by + bh;
    d[i + 3] = lit ? d[i + 3] : 0;
  }
  g.putImageData(all, 0, 0);
  g.globalCompositeOperation = "source-in", g.fillStyle = `rgb(${PANE})`, g.fillRect(0, 0, c.width, c.height);
  const half = new OffscreenCanvas(Math.ceil(c.width * FINE), Math.ceil(c.height * FINE));
  half.getContext("2d")!.drawImage(c, 0, 0, half.width, half.height);
  return half.transferToImageBitmap();
}

/** `day` is the part of the picture above `top`, in canvas pixels, where nothing moves. */
export function dusk(p: Picture, day: ImageBitmap, top: number) {
  const { ctx, data } = p, [W, H] = data.size, horizon = data.horizon / H, k = p.k * FINE;
  const sheet = () => { const c = new OffscreenCanvas(Math.round(W * k), Math.round(H * k)), g = c.getContext("2d")!; g.setTransform(k, 0, 0, k, 0, 0); return g; };
  const still = sheet(), all = sheet(), moving = sheet(); // what does not move, everything, and what moves alone
  // each light and how dark it must be before it goes on
  const quads = data.lights.map(([x, y, ...q], i) => ({ q: [x, y, ...q.map((n, j) => n + (j % 2 ? y : x))], at: 0.2 + 0.66 * dice(i) }));
  const lamps = [...data.lamps.map(([x, y, s], i) => ({ x, y, r: s * 0.34, glow: s * 5.5, at: 0.3 + 0.2 * dice(i + 0.5) })), ...data.bulbs.map(([x, y, r], i) => ({ x, y, r: r * 1.3, glow: r * 11, at: 0.24 + 0.16 * dice(i + 0.7) })), { x: data.band.deck[0], y: data.band.deck[1] - 20, r: 0, glow: data.band.deck[2] * 1.25, at: 0.42 }]; // the last is the light on the stage
  const on = (at: number, dark: number) => ease(clamp((dark - at) / 0.05));

  const glow = new OffscreenCanvas(64, 64), g = glow.getContext("2d")!, soft = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, a] of [[0, 0.8], [0.25, 0.42], [0.55, 0.14], [1, 0]]) soft.addColorStop(at, `rgba(${LAMP}, ${a})`);
  g.fillStyle = soft, g.fillRect(0, 0, 64, 64);

  function light(dark: number) {
    const air = still.createLinearGradient(0, 0, 0, H);
    const stop = (at: number, color: number[]) => air.addColorStop(at, `rgb(${color.map((c) => 255 - (255 - c) * dark)})`);
    for (const [at, color] of SKY) stop(at * horizon, color);
    for (const [at, color] of CITY) stop(horizon + at * (1 - horizon), color);
    still.globalCompositeOperation = "source-over", still.globalAlpha = 1, still.fillStyle = air, still.fillRect(0, 0, W, H);
    // round the lamps the evening is a little warmer
    for (const { x, y, glow: r, at } of lamps) {
      still.globalAlpha = on(at, dark);
      if (still.globalAlpha) still.drawImage(glow, x - r, y - r * 0.8, r * 2, r * 2);
    }
    still.fillStyle = `rgb(${PANE})`;
    for (const { q, at } of quads) {
      still.globalAlpha = on(at, dark);
      if (still.globalAlpha) still.beginPath(), still.moveTo(q[0], q[1]), still.lineTo(q[2], q[3]), still.lineTo(q[4], q[5]), still.lineTo(q[6], q[7]), still.fill();
    }
    for (const { x, y, r, at } of lamps) {
      still.globalAlpha = on(at, dark);
      if (still.globalAlpha) still.beginPath(), still.arc(x, y, r, 0, 7), still.fill();
    }
  }

  // the trains and boats once more, only their windows, moving as they do in the picture
  const lit: Record<string, ImageBitmap> = { train: windows(p.images.train), train2: windows(p.images.train2), boat: windows(p.images.boat, [0, 0.62, 0.3, 0.2], 125), "taxi-1": windows(p.images["taxi-1"], [0, 0.3, 1, 0.2], 125), "taxi-2": windows(p.images["taxi-2"], [0, 0.22, 1, 0.25], 125) };
  const place = (name: string, from: Record<string, ImageBitmap>) => { const l = data.layers.find((l) => l.name === name)!; moving.drawImage(from[name], l.x, l.y, l.w, l.h); };
  const shadow: Picture = { ...p, ctx: moving as unknown as CanvasRenderingContext2D, k, images: lit, draw: (name) => place(name, lit) };
  const fleet = boats(shadow), train = firstTrain(shadow).act, second: Act = secondTrain(shadow);
  /** Whatever stands in front of them. */
  const hide = (...names: string[]) => { moving.globalCompositeOperation = "destination-out"; for (const n of names) place(n, p.images); moving.globalCompositeOperation = "source-over"; };

  let made = -1, shown = 0;
  return {
    unseen: fleet.unseen,
    /** Lay the light over the rows from a to b, in canvas pixels, once they are painted. */
    over(t: number, a: number, b: number) {
      const dark = darkness(t);
      // the still part of the sheet changes slowly: a step that nobody can see at a time
      if (dark !== made && (Math.abs(dark - made) > 0.002 || dark === 0 || dark === 1)) light(dark), (made = dark);
      if (a < top && shown !== made) {
        ctx.save(), ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(day, 0, 0);
        if (made) ctx.globalCompositeOperation = "multiply", ctx.drawImage(still.canvas, 0, 0, still.canvas.width, top * FINE, 0, 0, day.width, top);
        ctx.restore(), (shown = made);
      }
      if (!made) return;
      const from = Math.floor(Math.max(top, a) * FINE), rows = Math.ceil(b * FINE) - from, { width } = still.canvas;
      moving.clearRect(0, 0, W, H);
      for (const n of ["boat", "taxi-2", "taxi-1"]) fleet.acts[n](t);
      hide("lake-street"), second(t), hide("lake-street-front", "riverfront"), train(t), hide("bridge-front", "foreground");
      all.setTransform(1, 0, 0, 1, 0, 0);
      all.globalAlpha = 1, all.globalCompositeOperation = "copy", all.drawImage(still.canvas, 0, 0);
      all.globalCompositeOperation = "lighten", all.globalAlpha = on(0.3, made), all.drawImage(moving.canvas, 0, 0);
      ctx.save(), ctx.setTransform(1, 0, 0, 1, 0, 0), (ctx.globalCompositeOperation = "multiply");
      ctx.beginPath(), ctx.rect(0, Math.max(top, a), W * p.k, b), ctx.clip();
      ctx.drawImage(all.canvas, 0, from, width, rows, 0, from / FINE, width / FINE, rows / FINE);
      ctx.restore();
    },
    close() { for (const i of [day, ...Object.values(lit)]) i.close(); },
  };
}
