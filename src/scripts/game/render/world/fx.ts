// Snow in motion: the flurry, and everything the rider throws up. This file
// decides when and how hard; fx-powder.ts and fx-flurry.ts draw it.

import { FLAT_HALF, LIP_X, LIP_Y, R } from "../../sim/pipe";
import type { Frame } from "../../sim/frame";
import type { LandingQuality } from "../../sim/state";
import { T } from "../../sim/tuning";
import { hashSeed, mulberry32 } from "../../rng";
import type { PartFactory, QualityTier } from "../part";
import { createFlurry } from "./fx-flurry";
import { GRAIN, MIST, createPowder, type Birth, type Kind } from "./fx-powder";
import { bakeWisps } from "./snow-maps";
import { downhillSpeed } from "../../sim/simulation";

const TAU = Math.PI * 2;
const FULL_CARVE = 20; // m/s through the transition at which an edge bites hardest
const CARVE_RATE = 760; // particles a second at full bite
const TUMBLE_RATE = 340;
/** Share of all those particles a tier gets, matched to its pool. */
const DENSITY: Record<QualityTier, number> = { low: 0.35, medium: 0.7, high: 1 };
const BIG_AIR = 2.2; // seconds of hang that count as a full-size landing
/** A frame that moves further down the hill than this is a cut, not riding. */
const JUMP = 3;

export const createFx: PartFactory = (ctx) => {
  const { reducedMotion } = ctx;
  // Its own stream: drawing from ctx.rand every frame would change the autopilot's choices
  const rand = mulberry32(hashSeed(`powder${ctx.rand()}`));
  const wisps = bakeWisps(ctx.renderer);
  const powder = createPowder({ ...ctx, rand }, wisps.texture);
  // Falling snow is ambient drift, so it goes; the rider's own spray is feedback, so it stays
  const flurry = reducedMotion ? null : createFlurry(ctx);
  ctx.scene.add(powder.mesh);
  if (flurry) ctx.scene.add(flurry.mesh);

  let landed: LandingQuality | null = null;
  let impact = 0;
  let launched = false;
  let cut = true;
  let lastDist = 0;
  /** Fractions of a particle owed from the last frame. */
  let owed = 0;
  let density = DENSITY[ctx.quality];

  const b: Birth = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, life: 0, opacity: 0 };
  const spread = (width: number) => (rand() - 0.5) * 2 * width;
  const between = (lo: number, hi: number) => lo + (hi - lo) * rand();

  /** Places the next particle on the snow under the rider; `along` is up the wall, `z` down the board. */
  function at(f: Readonly<Frame>, along: number, z: number): void {
    b.x = f.x + f.ny * along + f.nx * 0.04;
    b.y = f.y - f.nx * along + f.ny * 0.04;
    b.z = z;
  }

  /** Velocity in the surface's own frame: along the wall, off it, and down the hill. */
  function throwAt(f: Readonly<Frame>, along: number, off: number, z: number): void {
    b.vx = f.ny * along + f.nx * off;
    b.vy = -f.nx * along + f.ny * off;
    b.vz = z;
  }

  function birth(kind: Kind, size: number, life: number, opacity: number): void {
    b.size = size;
    b.life = life;
    b.opacity = opacity;
    powder.emit(kind, b);
  }

  const isMist = (share: number) => rand() < share;
  const grainBirth = (life: number) => birth(GRAIN, between(0.006, 0.022), life * between(0.6, 1.2), between(0.7, 1));

  /** How hard the edge is working: centripetal force, plus the push of a pump. */
  function biteOf(f: Readonly<Frame>): number {
    const curved = Math.abs(f.x) > FLAT_HALF && f.y < R;
    const force = curved ? Math.min((f.v / FULL_CARVE) ** 2, 1) : 0.05 * f.speed;
    return Math.min(force * (f.pumping ? 1 : 0.6), 1);
  }

  /** A rooster tail off the trailing edge, bending back up the pipe. */
  function carve(f: Readonly<Frame>, dt: number, downhill: number): void {
    const bite = biteOf(f);
    const heading = Math.sign(f.v);
    owed += bite * CARVE_RATE * density * dt;
    for (; owed >= 1; owed--) {
      const kick = Math.abs(rand() + rand() - 1);
      at(f, -heading * between(0, 0.7) - f.v * dt * rand(), between(0.05, 0.22));
      throwAt(f, f.v * between(0.12, 0.4), between(0.5, 3.4) * (0.4 + bite), -downhill * 0.5 + 3.2 * kick);
      if (isMist(0.45)) birth(MIST, between(0.05, 0.17), between(0.45, 1.1), 0.26 + 0.24 * bite);
      else grainBirth(0.55);
    }
  }

  /** The sheet of snow a board peels off the lip. */
  function burst(f: Readonly<Frame>, downhill: number): void {
    const power = Math.min(f.launchSpeed / 22, 1);
    const count = (50 + 190 * power) * density;
    for (let i = 0; i < count; i++) {
      b.x = f.side * (LIP_X - between(0, 0.12));
      b.y = LIP_Y + between(-0.5, 0.1);
      b.z = spread(0.75);
      b.vx = -f.side * between(-0.5, 1.9);
      b.vy = f.launchSpeed * between(0.12, 0.62);
      b.vz = -downhill * between(0.3, 0.9) + spread(0.9);
      if (isMist(0.35)) birth(MIST, between(0.06, 0.18), between(0.6, 1.3), 0.32);
      else grainBirth(0.95);
    }
  }

  /** Clean: a thin ring racing out across the snow, and a fine spray carried down the wall. */
  function ring(f: Readonly<Frame>, downhill: number): void {
    const count = (130 + 150 * impact) * density;
    const pace = 4.5 + 4.5 * impact;
    for (let i = 0; i < count; i++) {
      const a = TAU * (i / count) + spread(0.03);
      at(f, 0.25 * Math.sin(a), 0.4 * Math.cos(a));
      throwAt(f, pace * Math.sin(a) + f.v * 0.12, between(0.5, 1.1), pace * Math.cos(a) - downhill * 0.7);
      if (isMist(0.6)) birth(MIST, between(0.04, 0.09), between(0.45, 0.8), 0.62);
      else grainBirth(0.5);
    }
    for (let i = 0; i < count * 0.6; i++) {
      at(f, spread(0.2), spread(0.6));
      throwAt(f, f.v * between(0.25, 0.75), between(0.8, 3.2), -downhill * between(0.5, 1) + spread(0.8));
      if (isMist(0.4)) birth(MIST, between(0.06, 0.17), between(0.6, 1.2), 0.42);
      else grainBirth(0.7);
    }
  }

  /** Sketchy or worse: snow going everywhere. `mess` 0..1. */
  function explode(f: Readonly<Frame>, downhill: number, mess: number): void {
    const count = (130 + 620 * mess) * (0.6 + 0.4 * impact) * density;
    const force = 3 + 6 * mess;
    for (let i = 0; i < count; i++) {
      const a = TAU * rand();
      const out = Math.sqrt(rand()) * force;
      at(f, spread(0.5), spread(0.7));
      const along = out * Math.sin(a) + f.v * between(0, 0.8);
      throwAt(f, along, between(0.4, 1) * force * rand(), out * Math.cos(a) - downhill * 0.6);
      if (isMist(0.45)) birth(MIST, between(0.08, 0.2 + 0.2 * mess), between(0.7, 1.2 + mess), 0.3);
      else birth(GRAIN, between(0.008, 0.02 + 0.018 * mess), between(0.6, 1.4), 1);
    }
  }

  /** What a tumbling rider keeps kicking up until they stop. */
  function tumble(f: Readonly<Frame>, dt: number, downhill: number): void {
    const vigour = Math.min(f.downTimer / T.DOWN_TIME, 1) * (0.35 + 0.65 * Math.min(Math.abs(f.v) / 6, 1));
    owed += TUMBLE_RATE * density * vigour * dt;
    for (; owed >= 1; owed--) {
      at(f, spread(0.6), spread(0.6));
      throwAt(f, f.v * 0.5 + spread(2.2), between(0.5, 4) * vigour, -downhill * 0.5 + spread(2.2));
      if (isMist(0.55)) birth(MIST, between(0.08, 0.3), between(0.7, 1.5), 0.26);
      else birth(GRAIN, between(0.008, 0.034), between(0.5, 1), 1);
    }
  }

  return {
    update(f, dt) {
      if (cut || Math.abs(f.dist - lastDist) > JUMP || f.dist < lastDist) {
        powder.clear();
        launched = false;
        landed = null;
        owed = 0;
        cut = false;
      }
      lastDist = f.dist;
      powder.advance(dt, f.dist);
      if (dt === 0) return;

      const downhill = downhillSpeed(f.speed);
      if (launched) burst(f, downhill);
      if (landed === "clean") ring(f, downhill);
      else if (landed) explode(f, downhill, landed === "bail" ? 1 : 0.15);
      launched = false;
      landed = null;
      if (f.phase === "riding") carve(f, dt, downhill);
      else if (f.phase === "down") tumble(f, dt, downhill);
      powder.flush();
    },
    // Events fire mid-step with last frame's pose, so they wait for update()
    event(e) {
      if (e.type === "drop") cut = true;
      if (e.type === "launch") launched = true;
      if (e.type === "land") {
        landed = e.result.quality;
        impact = Math.min(e.result.airTime / BIG_AIR, 1);
      }
    },
    setQuality(tier) {
      density = DENSITY[tier];
      powder.setQuality(tier);
      flurry?.setQuality(tier);
    },
  };
};
