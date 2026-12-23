// The drawbridge under the first train. Now and then, when the train is long gone, the cars drive off, the two halves
// rise, slow and heavy, and come down again well before the next train. They are drawn from their measures, in the
// perspective of the picture; closed, they are line for line the still.
import type { Picture, Point } from "./picture";

type Side = Picture["data"]["bridge"]["far"];
const UP = 0.96; // radians
/** Seconds after the train has gone: the cars are clear, the halves are up, they start down, they are shut. */
const CLEAR = 14, RAISED = 40, LOWER = 52, SHUT = 79;
const ease = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);
const SPEED = 7; // of the cars, in metres per second

export interface Free { since: number; length: number }

export function drawbridge(p: Picture, free: (t: number) => Free | undefined) {
  const { ctx, k, images, data } = p, { sheet } = data, b = data.bridge, r = images.cutouts.width / sheet[0], [z0, z1] = b.z;
  const project = (x: number, y: number, z: number) => { const [X, Y, Z] = b.lens.map(([a, c, d, e]) => a * x + c * y + d * z + e); return [X / Z, Y / Z, Z]; };

  /** One half. side: -1 left, 1 right. Parts: under the cars, over them, and in front of the train. */
  function half(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, side: number, angle: number, part: "low" | "high" | "front") {
    const cos = Math.cos(angle), sin = Math.sin(angle), hinge = side * b.hinge;
    const at = (x: number, y: number, z: number) => { const u = x - hinge; return project(hinge + u * cos + side * y * sin, -side * u * sin + y * cos, z) as unknown as Point; };
    const line = (points: Point[], width: number, color: string) => { g.beginPath(); for (const [x, y] of points) g.lineTo(x, y); g.lineWidth = width, g.strokeStyle = color, g.stroke(); };
    const truss = ({ z, s, ink, iron, shine }: Side) => {
      for (const [x, y, u, v, w] of b.near.bars) {
        const l = [at(side * x, y, z), at(side * u, v, z)], wide = w * s;
        line(l, wide + 1.5, ink), line(l, wide, iron);
        if (shine && wide > 2.2) line(l.map(([a, c]) => [a - 0.3, c - wide * 0.24]), wide * 0.3, shine);
      }
    };
    const slab = ([fill, edge, y]: [string, string, number]) => {
      g.beginPath();
      for (const [x, z] of [[hinge, z0], [0, z0], [0, z1], [hinge, z1]]) { const [u, v] = at(x, y, z); g.lineTo(u, v); }
      g.closePath(), (g.fillStyle = fill), g.fill(), (g.lineWidth = 1), (g.strokeStyle = edge), g.stroke();
    };
    const from = Math.min(hinge, 0), to = Math.max(hinge, 0), y = b.track;
    g.lineCap = g.lineJoin = "round";
    if (part === "low") truss(b.far), slab(b.slabs[0]);
    else if (part === "high") {
      slab(b.slabs[1]);
      for (let x = from; x < to; x += 1.5) line([at(x, y + 0.1, z0 + 1.5), at(x, y + 0.1, z1 - 1.5)], 0.9, b.tie);
      for (const z of [z0 + 3, z0 + 5.6, z1 - 5.6, z1 - 3]) line([at(from, y + 0.3, z), at(to, y + 0.3, z)], 1, b.rail);
    } else {
      truss(b.near), line([at(from, y + 1.7, z0), at(to, y + 1.7, z0)], 1, b.post);
      for (let x = from; x < to; x += 2.6) line([at(x, y, z0), at(x, y + 1.7, z0)], 0.7, b.post);
    }
  }

  // shut, which is nearly always, the halves are three small pictures
  const corners = [project(-b.hinge - 2, -7, z0), project(b.hinge + 2, -7, z0), project(-b.hinge - 2, b.track + 3, z1), project(b.hinge + 2, b.track + 3, z1)];
  const [x0, y0, x1, y1] = [Math.min, Math.max].flatMap((f) => [0, 1].map((i) => Math.round(f(...corners.map((c) => c[i])) * k)));
  const shut = (part: "low" | "high" | "front") => {
    const c = new OffscreenCanvas(x1 - x0, y1 - y0), g = c.getContext("2d")!;
    g.setTransform(k, 0, 0, k, -x0, -y0), half(g, -1, 0, part), half(g, 1, 0, part);
    return c;
  };
  const still = { low: shut("low"), high: shut("high"), front: shut("front") };
  const draw = (part: "low" | "high" | "front", angle: number) => {
    if (angle) half(ctx, -1, angle, part), half(ctx, 1, angle, part);
    else ctx.drawImage(still[part], x0 / k, y0 / k, (x1 - x0) / k, (y1 - y0) / k);
  };

  const opens = (t: number) => { const f = free(t); return f && f.length > SHUT + 4 && f.since < SHUT + 1 ? f.since : undefined; };
  const angleAt = (t: number) => {
    const s = opens(t);
    return s === undefined || s <= CLEAR || s >= SHUT ? 0 : UP * (s < RAISED ? ease((s - CLEAR) / (RAISED - CLEAR)) : s < LOWER ? 1 : 1 - ease((s - LOWER) / (SHUT - LOWER)));
  };

  // The cars of the still drive off first. Later each comes by again in its own time, unless the bridge is about to open.
  const end = b.hinge + 5, left = project(-end, 0, z0)[0], right = project(end, 0, z0)[0], crossing = (2 * end + 5) / SPEED;
  const cars = (t: number) => {
    ctx.save(), ctx.beginPath(), ctx.rect(left, 0, right - left, 9999), ctx.clip();
    b.cars.forEach(([x, z, px, py, w, h, sx, sy], i) => {
      const way = z < (z0 + z1) / 2 ? 1 : -1, period = 53 + i * 11, start = 30 + i * 17, n = Math.floor((t - start) / period), enter = start + n * period;
      const s = Math.max(0, t - 1.5 - i * 0.7), first = x + way * SPEED * (s - 3 * (1 - Math.exp(-s / 3)));
      let now = first;
      if (Math.abs(first) > end + 5) {
        if (n < 0 || t - enter > crossing || opens(enter) !== undefined) return;
        now = -way * (end + 2.5) - 2.3 + way * SPEED * (t - enter);
      }
      const [a, c, d] = project(x + 2.3, b.deck, z), [u, v, e] = project(now + 2.3, b.deck, z), q = d / e;
      ctx.drawImage(images.cutouts, sx * r, sy * r, w * r, h * r, u + (px - a) * q, v + (py - c) * q, w * q, h * q);
    });
    ctx.restore();
  };

  return {
    behind(t: number) { const a = angleAt(t); draw("low", a); if (!a) cars(t); draw("high", a); },
    front(t: number) { draw("front", angleAt(t)); },
  };
}
