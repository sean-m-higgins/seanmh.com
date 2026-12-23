// Boats. Each goes only where its bow points. One taxi and the canoe leave behind the railway bridge at the right and
// come back, much later, from the left. For the others there is no way out of the picture: they go a part of their
// way, rest until the wake has died away, and set off again. When nobody is looking they return to where they began.
import type { Act, Picture, Point, View } from "./picture";
import { crew } from "./rowing";
import { spray } from "./water";

const TAU = Math.PI * 2, STROKES = 6;
// heave: how far it rises, in units. roll: in degrees. beat: seconds
type Float = { heave: number; roll: number; beat: number };
// bow: 1 right, -1 left. room: how far it goes in all, in units, on the desktop and the phone picture: inside `ways` in
// the data, and clear of the docks, the steps and the boats beside it. legs: how far of that each part takes it, and in how
// many seconds. rests: seconds between the parts. stern: beyond this x there is only wake.
type Leg = [till: number, time: number];
const LEGS: Record<string, Float & { bow: 1 | -1; room: Record<View, number>; legs: Leg[]; rests: number[]; stern: Record<View, number> }> = {
  "taxi-2": { bow: -1, room: { desktop: 311, phone: 100 }, legs: [[0.33, 105], [0.67, 105], [1, 105]], rests: [47, 80], stern: { desktop: 1457, phone: 533 }, heave: 0.7, roll: 0.25, beat: 4.6 },
  "fire-boat": { bow: 1, room: { desktop: 90, phone: 70 }, legs: [[0.5, 120], [1, 120]], rests: [95], stern: { desktop: 1196, phone: 443.5 }, heave: 0.9, roll: 0.3, beat: 5.7 },
  "sail-1": { bow: 1, room: { desktop: 1400, phone: 700 }, legs: [[0.22, 72], [0.85, 210], [1, 64]], rests: [42, 71], stern: { desktop: 685, phone: 139 }, heave: 1.1, roll: 1.1, beat: 4.1 },
  "sail-2": { bow: -1, room: { desktop: 330, phone: 160 }, legs: [[0.25, 84], [0.5, 84], [0.75, 84], [1, 84]], rests: [66, 48, 90], stern: { desktop: 1827, phone: 811.5 }, heave: 1.2, roll: 0.9, beat: 5.3 },
  eight: { bow: -1, room: { desktop: 190, phone: 8 }, legs: [[0.2, 34], [0.4, 34], [0.6, 34], [0.8, 34], [1, 34]], rests: [40, 62, 47, 75], stern: { desktop: 2115, phone: 868.5 }, heave: 0.5, roll: 0.12, beat: 3.7 },
  barge: { bow: 1, room: { desktop: 60, phone: 0 }, legs: [[0.5, 110], [1, 110]], rests: [120], stern: { desktop: 903.5, phone: 335.5 }, heave: 0.5, roll: 0.06, beat: 7.9 },
  kayak: { bow: 1, room: { desktop: 70, phone: 36 }, legs: [[0.33, 62], [0.67, 62], [1, 62]], rests: [51, 77], stern: { desktop: 1529, phone: 601 }, heave: 0.5, roll: 0.8, beat: 2.9 },
};
const LONGEST = 560; // by then all of them have arrived
// units per second, and seconds out of sight. On the phone the island closes the way back: the canoe stays away.
const LOOPS: Record<string, Float & { speed: Record<View, number>; away: Record<View, number> }> = {
  "taxi-1": { speed: { desktop: 5.2, phone: 2.9 }, away: { desktop: 40, phone: 45 }, heave: 0.9, roll: 0.25, beat: 4.9 },
  canoe: { speed: { desktop: 5.1, phone: 1.8 }, away: { desktop: 70, phone: Infinity }, heave: 0.9, roll: 0.7, beat: 3.3 },
};
// the tour boat after 15 metres straight downriver, and the outline of its hull, clear of the wake on both sides
const TOUR: Record<View, { x: number; y: number; grow: number; hull: Point[]; below: number }> = {
  desktop: { x: -18.2, y: 104.4, grow: 1.039, below: 2310, hull: [[1284, 2253], [1368, 2253], [1372, 2310], [1262, 2310]] },
  phone: { x: -9.7, y: 77.1, grow: 1.039, below: 2070, hull: [[499, 2038], [541, 2038], [542.5, 2070], [482, 2070]] },
};
// the coach's launch lies in the middle of two wakes
const LAUNCH = { desktop: [2236, 77], phone: [932, 43] };

/** From 0 to 1 in `time` seconds: away gently, steady, and a long glide to a stop. */
function voyage(t: number, time: number) {
  const pull = 8, glide = Math.min(45, time * 0.45), top = 1 / (time - pull / 2 - glide / 2);
  if (t < pull) return (top * t * t) / (2 * pull);
  const left = Math.max(0, time - t);
  return left > glide ? top * (t - pull / 2) : 1 - (top * left * left) / (2 * glide);
}
/** Along a way in parts: how far (0 to 1), how much wake there is, and seconds into the latest part. */
function course(t: number, { legs, rests }: { legs: Leg[]; rests: number[] }) {
  let leg = 0;
  while (leg < rests.length && t >= legs[leg][1] + rests[leg]) t -= legs[leg][1] + rests[leg++];
  const [till, time] = legs[leg], from = leg ? legs[leg - 1][0] : 0;
  // the wake dies away with the way that is left; in the still, where it all begins, it is there
  const wake = Math.min(leg ? t / 12 : 1, (time + 4 - t) / 22, 1);
  return { v: from + (till - from) * voyage(t, time), wake: Math.max(0, wake), s: t };
}

export function boats(p: Picture) {
  const { data, ctx, scale, draw, view } = p, [W, H] = data.size;
  const box = (name: string) => data.layers.find((l) => l.name === name)!;
  let since = 0; // when this voyage began
  const afloat = (name: string, t: number, dx: number, dy: number, grow: number, { heave, roll, beat }: Float, paint: () => void) => {
    const [x, y] = data.at[name];
    ctx.save();
    ctx.translate(x + dx, y + dy + heave * scale * Math.sin((TAU * t) / beat));
    ctx.rotate(((roll * Math.PI) / 180) * Math.sin((TAU * t) / (beat * 1.31))), ctx.scale(grow, grow), ctx.translate(-x, -y);
    paint();
    ctx.restore();
  };
  /** The layer, with as much of its wake as there is: `solid` is all that is not wake. */
  const trailing = (name: string, solid: Path2D, wake: number) => {
    if (wake === 1) return draw(name);
    if (wake) {
      const rest = new Path2D(solid);
      rest.rect(-W, 0, 3 * W, 2 * H);
      ctx.save(), ctx.clip(rest, "evenodd"), (ctx.globalAlpha = wake), draw(name), ctx.restore();
    }
    ctx.save(), ctx.clip(solid), draw(name), ctx.restore();
  };

  const acts: Record<string, Act> = {}, row = crew(p, STROKES);
  for (const [name, boat] of Object.entries(LEGS)) {
    const { bow, room } = boat, solid = new Path2D(), stern = boat.stern[view];
    solid.rect(bow > 0 ? stern : stern - 2 * W, 0, 2 * W, 2 * H);
    if (name === "eight") solid.rect(LAUNCH[view][0], 0, LAUNCH[view][1], 2 * H);
    const sail = (t: number, paint: (now: ReturnType<typeof course>) => void) => {
      const now = course(t - since, boat);
      if (!room[view]) now.wake = Math.max(0, Math.min(1, (40 - t + since) / 22)); // it lies still from the start
      afloat(name, t, bow * room[view] * now.v, 0, 1, boat, () => paint(now));
    };
    acts[name] = (t) => sail(t, ({ wake, s }) => { trailing(name, solid, wake); if (name === "eight") row(s); });
    // the fire boat takes its jets along
    if (name === "fire-boat") acts["fire-boat-jets"] = (t) => sail(t, () => {
      draw("fire-boat-jets");
      data.jets.forEach((arc, i) => spray(ctx, arc, 2.6 * scale, t, i * 7));
    });
  }
  for (const [name, boat] of Object.entries(LOOPS)) {
    const { x, w } = box(name), speed = boat.speed[view], pull = 8, out = W - x + 10, whole = out + x + w + 10, first = out / speed + pull, round = whole / speed + boat.away[view];
    acts[name] = (t) => {
      const s = t - since, again = s - first - boat.away[view];
      if (s > first && again < 0) return;
      const dx = s <= first ? speed * (s < pull ? (s * s) / (2 * pull) : s - pull / 2) : (again % round) * speed - x - w - 10;
      if (dx < out) afloat(name, t, dx, 0, 1, boat, () => draw(name));
    };
  }
  const { x, y, grow, hull, below } = TOUR[view], solid = new Path2D();
  hull.forEach((q) => solid.lineTo(...q)), solid.closePath(), solid.rect(0, below, W, H);
  acts.boat = (t) => {
    const { v, wake } = course(t - since, { legs: [[0.33, 88], [0.67, 88], [1, 88]], rests: [58, 84] });
    afloat("boat", t, x * v, y * v, 1 + (grow - 1) * v, { heave: 0.7, roll: 0.3, beat: 6.1 }, () => trailing("boat", solid, wake));
  };
  return {
    acts,
    /** Out of sight, boats that have arrived go back to where they began. */
    unseen(t: number) {
      if (t - since > LONGEST) since = t;
    },
  };
}
