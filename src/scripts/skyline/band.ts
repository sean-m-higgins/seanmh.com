// The punk band. One beat for all five, and everybody plays in their own way; between songs they catch their breath.
// The players are paper puppets: scripts/pack-skyline.mjs cuts them into limbs, which turn about their joints here.
import type { Act, Picture, Point } from "./picture";

const BEAT = 0.5; // seconds
/** Beats that a song lasts (in eights), and seconds of rest after it. The still is the first beat of an eight: the picture opens one eight into the first song. */
const SET: [beats: number, rest: number][] = [[40, 19], [48, 26], [32, 17], [56, 31]];
const COUNT_IN = 4;

/** What a player does at one moment. Angles are in radians against the clock, as in src/lib/skyline/band.js. */
interface Pose { turn: Record<string, number>; lean?: number; lift?: number }
/** Beats since the song began, how long it is, and seconds on the clock for whatever goes on between songs. */
type Part = (b: number, end: number, t: number) => Pose;

const ease = (u: number) => u * u * (3 - 2 * u), clamp = (u: number) => Math.max(0, Math.min(1, u));
/** A value that goes from key to key and stops at each. */
function keys(b: number, list: [number, number][]) {
  const i = list.findIndex(([at]) => at > b);
  if (i < 1) return i ? list.at(-1)![1] : list[0][1];
  const [[a, v], [c, w]] = [list[i - 1], list[i]];
  return v + (w - v) * ease((b - a) / (c - a));
}
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** 1 on each beat, and falling away before and after it. */
const hit = (b: number, sharp = 3) => ((1 + Math.cos(2 * Math.PI * b)) / 2) ** sharp;
/** From how they stand between songs to how they play. */
const into = (b: number, end: number, from: number, to = end) => ease(clamp((b - from) / 1.5)) * (1 - ease(clamp((b - to) / 2)));
const blend = (rest: number, play: number, on: number) => rest + (play - rest) * on;
const breath = (t: number, beat: number) => Math.sin((2 * Math.PI * t) / beat);

const PARTS: Record<string, Part> = {
  // counts in with the sticks, then right hand on every beat, left hand on two and four
  drummer(b, end, t) {
    const on = into(b, end, -COUNT_IN - 1.5), count = b < 0;
    return {
      turn: {
        armR: blend(-0.1, count ? 0.55 - 0.3 * hit(b, 2) : 0.62 * (1 - hit(b, 0.8)), on),
        armL: blend(0.86, count ? 0.12 + 0.3 * hit(b, 2) : 0.88 * hit((b - 1) / 2, 2), on),
        head: blend(0.05 * breath(t, 5.3), -0.12 * Math.sin((Math.PI * b) / 2), on),
      },
    };
  },
  // the bass player: a high kick at the head of every eight, and a deep nod
  kicker(b, end, t) {
    const on = into(b, end, 0), eight = mod(b + 4, 8) - 4;
    const kick = b > -1 && b < end - 1 ? keys(eight, [[-1, 0], [-0.75, -0.06], [0, 1], [0.7, 0.96], [1.7, 0]]) : 0;
    return {
      turn: { leg: -1.93 * (1 - kick), arm: blend(0, 0.13 * Math.sin(2 * Math.PI * b), on), head: blend(-0.1 + 0.05 * breath(t, 6.1), 0.14 * Math.sin(Math.PI * b), on) },
      lean: blend(0.008 * breath(t, 7.3), 0.02 * Math.sin((Math.PI * b) / 2), on) * (1 - kick),
    };
  },
  // two great circles of the arm, then down on the strings for the rest of the eight
  windmill(b, end, t) {
    const full = 2 * Math.PI, on = into(b, end, 0), strings = 2.86, two = 2 * full;
    const arm = b < 0 ? keys(b, [[-1.5, strings], [0, full]]) : b >= end ? strings
      : keys(mod(b, 8), [[0, 0], [2, full], [4, two], [5, two + 3.05], [5.5, two + 2.65], [6, two + 3.05], [6.5, two + 2.65], [7, two + 3.05], [8, b >= end - 8 ? two + strings : 3 * full]]);
    return { turn: { arm, head: blend(0.1 + 0.05 * breath(t, 5.7), 0.16 * Math.sin((Math.PI * b) / 2), on) }, lean: blend(0.008 * breath(t, 6.7), 0.022 * Math.sin((Math.PI * b) / 2), on) };
  },
  // off the ground on the first beat of every four
  jumper(b, end, t) {
    const four = mod(b + 2, 4) - 2, air = 0.62, jumps = b > -2 && b < end - 2, on = into(b, end, 0);
    const lift = jumps && Math.abs(four) < air ? 0.42 - 0.42 * (four / air) ** 2 : jumps ? -0.13 * Math.sin(Math.PI * clamp((Math.abs(four) - air) / 0.6)) : 0;
    return { lift: lift - 0.035 * on * (jumps && Math.abs(four) < 1.22 ? 0 : hit(b, 1) * clamp((Math.abs(four) - 1.22) * 4)), turn: { arm: blend(0, 0.09 * Math.sin(2 * Math.PI * b), on), head: blend(0.06 * breath(t, 6.3), 0.15 * Math.sin((Math.PI * b) / 2), on) }, lean: 0.01 * breath(t, 8.3) * (1 - on) };
  },
  // the fist goes up with the beat and hangs down between songs
  singer(b, end, t) {
    const on = into(b, end, -2, end + 1);
    return {
      turn: { arm: blend(-2.35 + 0.03 * breath(t, 5.1), -0.26 * (1 - hit(b / 2, 1)), on), head: blend(-0.05 + 0.06 * breath(t, 7.1), -0.1 * (1 - Math.cos((Math.PI * b) / 2)) + 0.05 * Math.sin(Math.PI * b), on) },
      lean: blend(0.008 * breath(t, 8.9), 0.028 * Math.sin((Math.PI * b) / 4), on),
    };
  },
};

/** Beats since the song that is on, or the last one, began; and its length. During the count-in the beats are below 0. */
function song(t: number): [number, number] {
  let start = -8 * BEAT;
  for (let i = 0; ; i++) {
    const [beats, rest] = SET[i % SET.length], next = start + beats * BEAT + rest;
    if (t < next - (COUNT_IN + 2) * BEAT) return [(t - start) / BEAT, beats];
    if (t < next) return [(t - next) / BEAT, SET[(i + 1) % SET.length][0]];
    start = next;
  }
}

export function band({ data, ctx, k, images, draw }: Picture): Act {
  const { sheet } = data, { over, kit, players, deck: [x, y, w, h] } = data.band, r = images.cutouts.width / sheet[0];
  const team = ["drummer", "kicker", "windmill", "jumper", "singer"].map((name) => ({ name, ...players[name] })); // back to front
  // the same limbs in the colour of the shadow
  const shade = Object.fromEntries([...new Set(team.map((p) => p.tint))].map((tint) => {
    const c = new OffscreenCanvas(images.cutouts.width, images.cutouts.height), g = c.getContext("2d")!;
    g.drawImage(images.cutouts, 0, 0), (g.globalCompositeOperation = "source-in"), (g.fillStyle = tint), g.fillRect(0, 0, c.width, c.height);
    return [tint, c];
  }));
  const deck = new Path2D();
  // inside the inked rim; seen from a little to one side, the circle leans
  for (let a = 0; a < 6.28; a += 0.05) deck.lineTo(x + (w - 1.5) * (Math.cos(a) + 0.05 * Math.sin(a)), y - (h - 1.5) * Math.sin(a));
  const put = (from: CanvasImageSource, [x, y, w, h, sx, sy]: number[]) => ctx.drawImage(from, sx * r, sy * r, w * r, h * r, x, y, w, h);
  const about = ([x, y]: Point, a: number) => { ctx.translate(x, y), ctx.rotate(-a), ctx.translate(-x, -y); };

  function puppet({ foot, metre, limbs, pieces }: (typeof team)[0], { turn, lean = 0, lift }: Pose, from: CanvasImageSource) {
    ctx.save();
    about(foot, lean);
    if (lift !== undefined) ctx.translate(0, (0.42 - lift) * metre);
    // legs: tucked up at the top, reaching down lower, knees bent on the deck, or just standing
    const legs = lift === undefined ? 0 : lift > 0.3 ? 0 : lift > 0.14 ? 1 : lift > 0 ? 2 : lift < -0.06 ? 3 : 4;
    for (const [limb, pose, ...box] of pieces) {
      if (limb === "legs" && pose !== legs) continue;
      ctx.save();
      if (limb === "legs" && lift! <= 0) {
        const hip = limbs.legs[1], s = (0.92 + lift!) / (legs === 3 ? 0.82 : 0.92); // the soles stay on the deck
        ctx.translate(0, hip), ctx.scale(1, s), ctx.translate(0, -hip);
      } else if (turn[limb]) about(limbs[limb], turn[limb]);
      put(from, box);
      ctx.restore();
    }
    ctx.restore();
  }

  return (t) => {
    const [b, end] = song(t), poses = team.map((p) => PARTS[p.name](b, end, t));
    draw("island");
    ctx.save(), ctx.clip(deck), (ctx.imageSmoothingQuality = "high");
    team.forEach((p, i) => {
      // lying on the deck, away from the sun
      const fy = p.foot[1], flat = (0.46 * h) / w;
      ctx.save(), ctx.transform(1, 0, -0.583, flat, 0.583 * fy, fy - flat * fy);
      puppet(p, poses[i], shade[p.tint]), ctx.restore();
    });
    ctx.restore();
    put(images.cutouts, over);
    team.forEach((p, i) => { puppet(p, poses[i], images.cutouts); if (!i) put(images.cutouts, kit); });
    ctx.setTransform(k, 0, 0, k, 0, 0);
  };
}
