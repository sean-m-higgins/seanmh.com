// Two 'L' lines, each with a timetable of its own.
import type { Free } from "./bridge";
import type { Act, Picture } from "./picture";
import { strip } from "./strip";

/** Seconds that a train stays away, and which way it goes next: 1 as in the still, -1 the other way. */
type Timetable = [away: number, way: 1 | -1][];
// during the longest pause the drawbridge opens (bridge.ts)
const FIRST: Timetable = [[24, 1], [86, -1], [29, 1], [47, 1], [35, -1]];
const SECOND: Timetable = [[37, -1], [58, 1], [44, 1], [66, -1]];

/**
 * Where a train is, in metres past its place in the still. It waits there, pulls away like something heavy, and
 * then crosses again and again from one end of its line to the other. While it is out of the picture: for how long it
 * has been, and for how long in all.
 */
function runs(from: number, to: number, speed: number, wait: number, pull: number, table: Timetable) {
  const rolled = (t: number) => speed * (t - pull * (1 - Math.exp(-t / pull)));
  let first = wait; // the end of the first run
  while (rolled(first - wait) < to) first += 0.1;
  const run = (to - from) / speed, round = table.reduce((sum, [away]) => sum + away + run, 0);
  return (t: number): { at?: number; free?: Free } => {
    if (t < first) return { at: t < wait ? 0 : rolled(t - wait) };
    let s = (t - first) % round;
    for (const [away, way] of table) {
      if (s < away) return { free: { since: s, length: away } };
      s -= away;
      if (s < run) {
        // a little slower in the middle, where it is on the bridge
        const u = s / run, x = u + (0.22 * Math.sin(2 * Math.PI * u)) / (2 * Math.PI);
        return { at: way > 0 ? from + (to - from) * x : to - (to - from) * x };
      }
      s -= run;
    }
    return {};
  };
}

/** The train on the bridge. The line ends out of sight behind a tower on either side. */
export function firstTrain({ data, ctx, draw }: Picture): { act: Act; free: (t: number) => Free | undefined } {
  const { from, to, carPx } = data.track, box = data.layers.find((l) => l.name === "train")!, metre = carPx / 19;
  const slope = (to[1] - from[1]) / (to[0] - from[0]);
  const where = runs((from[0] - box.x - box.w) / metre, (to[0] - box.x) / metre, 10.5, 3, 5, FIRST);
  const act = (t: number) => {
    const m = where(t).at;
    if (m === undefined) return;
    ctx.save();
    ctx.beginPath(), ctx.rect(from[0], 0, to[0] - from[0], data.size[1]), ctx.clip();
    ctx.translate(m * metre, m * metre * slope);
    draw("train");
    ctx.restore();
  };
  return { act, free: (t) => where(t).free };
}

/** The train that comes out of the bottom of the picture. Its way is measured in depth, which falls as it comes. */
export function secondTrain(p: Picture): Act {
  const { cars, spacing, still, ways } = p.data.train2, path = ways.train.path, car = strip(p, "train2", "train");
  const where = runs(still - path.at(-1)![0], still - path[0][0] + cars * spacing, 7, 9, 6, SECOND);
  return (t) => {
    const m = where(t).at;
    if (m === undefined) return;
    for (let i = cars - 1; i >= 0; i--) car(still - m + i * spacing, i ? 1 : 0);
  };
}
