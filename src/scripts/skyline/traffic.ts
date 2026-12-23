// Cars on Wacker Drive: one lane towards us and round the corner, one lane back.
import type { Act, Picture } from "./picture";
import { strip } from "./strip";

const TAU = Math.PI * 2;
// where each car starts, as a part of the way. They keep this order, so the gaps never close.
const LANES = {
  away: { speed: -5.6, cars: [0.03, 0.2, 0.34, 0.55, 0.71, 0.88] },
  towards: { speed: 6.6, cars: [0.07, 0.19, 0.4, 0.52, 0.67, 0.79, 0.93] },
};
// The cars parked at the kerb belong to the foreground layer, but the lane beside them is nearer to us.
// Where they stand: x, y, w, h.
const PARKED = {
  desktop: [[1868, 2453, 33, 31], [1919, 2537, 38, 34], [1990, 2597, 46, 24], [1990, 2621, 26, 8], [2090, 2646, 53, 36], [2203, 2683, 55, 36]],
  phone: [[735, 2175, 17, 20], [757, 2235, 20, 20], [791, 2277, 24, 22], [839, 2310, 28, 22], [894, 2333, 30, 21]],
};

export function traffic(p: Picture): { road: Act; passing: Act } {
  const { ctx } = p, parked = new Path2D();
  for (const [x, y, w, h] of PARKED[p.view]) parked.rect(x, y, w, h);
  const lanes = Object.entries(LANES).map(([name, { speed, cars }]) => {
    const path = p.data.traffic.ways[name].path, from = path[0][0], length = path.at(-1)![0] - from;
    return { draw: strip(p, "traffic", name), speed, from, length, cars };
  });
  const drive = ({ draw, speed, from, length, cars }: (typeof lanes)[0], t: number) => {
    cars.forEach((start, i) => {
      // every car hurries and dawdles in its own time, by up to 14 metres
      const dawdle = 14 * Math.sin((TAU * t) / (31 + i * 5) + i * 2.1), s = (((start * length + speed * t + dawdle) % length) + length) % length;
      ctx.globalAlpha = Math.min(1, s / 60); // out of the haze, far upriver
      draw(from + s, i % 3);
    });
    ctx.globalAlpha = 1;
  };
  return {
    road: (t) => lanes.forEach((lane) => drive(lane, t)),
    /** Again over the parked cars, once the foreground is drawn. */
    passing(t) {
      ctx.save(), ctx.clip(parked);
      drive(lanes[0], t);
      ctx.restore();
    },
  };
}
