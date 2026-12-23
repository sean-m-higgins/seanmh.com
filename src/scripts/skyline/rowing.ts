// The eight and its coach, drawn stroke by stroke. At rest it is line for line what eight() in src/lib/skyline/river.js draws.
import type { Picture, Point } from "./picture";

const STROKE = 3.4; // seconds
const OAR = "#e6b27a", BLADE = "#f6ecd8", FOAM = "#eaf6ee", SHIRTS = ["#2f8089", "#8ccbcd"], SKIN = ["#e9c39a", "#8a5f45", "#c98f68"];
const ease = (u: number) => u * u * (3 - 2 * u), mix = (a: number, b: number, u: number) => a + (b - a) * u;

/** Returns draw(s): the crew s seconds into a spell of `strokes` strokes; before and after it they sit still. */
export function crew({ data, ctx }: Picture, strokes: number) {
  const { lens, metre: m, ink, shade } = data.rowing;
  // u metres towards the bow, v up, w away from us
  const at = (u: number, v: number, w = 0): Point => {
    const [x, y, z] = lens.map(([a, b, c, d]) => a * u + b * v + c * w + d);
    return [x / z, y / z];
  };
  const line = (points: Point[], width: number, color: string, close = false) => {
    ctx.beginPath(), points.forEach((p) => ctx.lineTo(...p));
    if (close) ctx.closePath();
    ctx.lineWidth = width, ctx.strokeStyle = color, ctx.stroke();
  };
  const dot = ([x, y]: Point, r: number, color: string) => { ctx.beginPath(), ctx.arc(x, y, r * m, 0, 7), (ctx.fillStyle = color), ctx.fill(); };
  const ring = ([x, y]: Point, grow: number, alpha: number) => {
    ctx.globalAlpha = alpha, ctx.strokeStyle = FOAM, ctx.lineWidth = 1;
    ctx.beginPath(), ctx.ellipse(x, y + 2, m * 0.8 * grow, m * 0.3 * grow, 0, 0, 7), ctx.stroke(), (ctx.globalAlpha = 1);
  };

  return (s: number) => {
    const done = Math.max(0, Math.min(strokes, s / STROKE)), part = done % 1;
    // the blades come out of the water and swing forward, dip in, and pull
    const back = part < 0.6 ? ease(part / 0.6) : 1 - ease((part - 0.6) / 0.4), lifted = part < 0.6 ? Math.sin(Math.PI * (part / 0.6)) ** 0.7 : 0;
    const reach = mix(-1.5, 1.4, back), high = 0.15 + 0.62 * lifted, slide = -0.28 * back;
    const oar = (i: number, side: number) => {
      const u = -4.9 + i * 1.35, w = Math.sqrt(3.7 ** 2 + 1.5 ** 2 - reach ** 2), tip = at(u + reach, high, side * w);
      // the ring that the last stroke left stays behind on the water and dies away
      if (lifted) ring(at(u - 1.5 - part * 1.6, 0.15, side * 3.7), 1 + part * 0.9, 0.8 * (1 - part / 0.6));
      line([at(u, 0.75), tip], 1.7, OAR), line([at(u + reach * 0.8, high + 0.05, side * w * 0.84), tip], 4 - 1.7 * lifted, BLADE);
      if (!lifted) ring(tip, 1 - 0.4 * back, 0.8);
    };
    ctx.lineJoin = ctx.lineCap = "round";
    for (let i = 0; i < 8; i += 2) oar(i, 1);
    const hull = [at(-9, 0.45), at(-6, 0.1, -0.4), at(6, 0.1, -0.4), at(9.4, 0.5), at(6, 0.62, 0.3), at(-6, 0.62, 0.3)];
    line([at(-8, -0.25, -0.6), at(8, -0.25, -0.6)], m * 0.4, shade);
    ctx.beginPath(), hull.forEach((p) => ctx.lineTo(...p)), (ctx.fillStyle = "#f7efda"), ctx.fill();
    line(hull, 1.4, ink, true);
    for (let i = 0; i < 9; i++) {
      const cox = i === 8, u = cox ? 6.6 : -4.9 + i * 1.35 + slide, lean = cox ? 0.1 * back : mix(0.35, -0.42, back), head = at(u + lean * 1.2, 1.88);
      line([at(u, 0.5), at(u + lean, 1.45)], m * 0.56, ink), line([at(u, 0.55), at(u + lean, 1.4)], m * 0.4, cox ? "#c99a4b" : SHIRTS[i % 2]);
      dot(head, 0.33, ink), dot(head, 0.25, SKIN[i % 3]);
    }
    for (let i = 1; i < 8; i += 2) oar(i, -1);
    // the coach stands in the launch and beats time with one arm
    const c = (u: number, v: number) => at(u - 21, v, -3.5), nod = 0.12 * back;
    line([c(-0.6, 0.9), c(-0.5 + nod, 2.3)], m * 0.55, ink), dot(c(-0.45 + nod, 2.75), 0.34, ink), dot(c(-0.45 + nod, 2.75), 0.26, SKIN[0]);
    line([c(-0.4 + nod, 2.1), c(0.6 + nod - 0.15 * back, 2.5 + 0.65 * back)], m * 0.18, ink);
  };
}
