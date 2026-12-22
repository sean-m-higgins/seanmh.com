import type { CombatEvent } from "../combat.ts";
import type { Ink, Inks } from "./inks.ts";
import { star } from "./shapes.ts";
import { WORLD, type Point } from "./world.ts";

export interface Effects {
  handle(event: CombatEvent, contact: Point): void;
  /** A body meets the canvas. */
  land(): void;
  update(dt: number): void;
  /** Behind the fighters, so a glove on a chin is never hidden by its own impact. */
  drawBehind(context: CanvasRenderingContext2D): void;
  drawFront(context: CanvasRenderingContext2D): void;
}

type Kind = "star" | "sweat" | "blot" | "paper" | "dust";

interface Scrap {
  kind: Kind;
  ink: Ink;
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  size: number;
  age: number;
  life: number;
}

/** Enough for a knockdown. When they run out, the oldest scrap is reused. */
const POOL = 110;
const GRAVITY: Record<Kind, number> = { star: 0, sweat: 900, blot: 700, paper: 190, dust: -14 };
const DRAG: Record<Kind, number> = { star: 0, sweat: 1.2, blot: 1.6, paper: 2.2, dust: 3 };

const isBehind = (scrap: Scrap) => scrap.kind !== "sweat" && scrap.kind !== "paper";
const between = (low: number, high: number) => low + Math.random() * (high - low);

export function createEffects(inks: Inks, reducedMotion: boolean): Effects {
  const pool: Scrap[] = Array.from({ length: POOL }, () => ({
    kind: "star", ink: "cream", x: 0, y: 0, vx: 0, vy: 0, turn: 0, spin: 0, size: 0, age: 1, life: 0,
  }));
  let next = 0;

  function throwScrap(kind: Kind, ink: Ink, from: Point, angle: number, speed: number, size: number, life: number): Scrap {
    const scrap = pool[next];
    next = (next + 1) % POOL;
    scrap.kind = kind;
    scrap.ink = ink;
    scrap.x = from.x;
    scrap.y = from.y;
    scrap.vx = Math.cos(angle) * speed;
    scrap.vy = Math.sin(angle) * speed;
    scrap.turn = between(0, Math.PI * 2);
    scrap.spin = 0;
    scrap.size = size;
    scrap.age = 0;
    scrap.life = life;
    return scrap;
  }

  /** A blow: one star, sweat off the head, ink off the glove. `way` is where it was going. */
  function impact(at: Point, way: 1 | -1, ink: Ink, force: number): void {
    throwScrap("star", ink, at, 0, 0, 96 * force, 0.17);
    const out = way > 0 ? 0 : Math.PI;
    for (let i = 0; i < 9 * force; i++) {
      throwScrap("sweat", "cream", at, out + way * between(-1.25, 0.25), between(260, 640) * force, between(5, 10), between(0.3, 0.55));
    }
    for (let i = 0; i < 6 * force; i++) {
      throwScrap("blot", ink, at, out + between(-1.1, 1.1), between(120, 420) * force, between(3, 9), between(0.25, 0.45));
    }
  }

  function land(): void {
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1;
      const from = { x: WORLD.opponentX + 20 + side * between(20, 100), y: WORLD.floor + between(0, 8) };
      throwScrap("dust", "cream", from, -Math.PI / 2 + side * between(1, 1.5), between(80, 300), between(8, 17), between(0.45, 0.8));
    }
    for (let i = 0; i < 56; i++) {
      const from = { x: between(180, 860), y: between(-60, 90) };
      const scrap = throwScrap("paper", i % 3 ? "cream" : "red", from, between(0.6, 2.5), between(40, 260), between(6, 12), between(1.7, 2.5));
      scrap.spin = between(-7, 7);
    }
  }

  function drawScrap(context: CanvasRenderingContext2D, scrap: Scrap): void {
    const spent = scrap.age / scrap.life;
    const { x, y, size, kind } = scrap;
    if (kind === "star") {
      // Biggest at the moment of contact, then a hole opens from the middle.
      const reach = size * (0.75 + 0.45 * spent);
      star(context, x, y, reach, reach * 0.42, 9, scrap.turn, inks("key"));
      star(context, x, y, reach * 0.88, reach * 0.36, 9, scrap.turn, inks(scrap.ink));
      star(context, x, y, reach * (0.3 + 0.55 * spent), reach * (0.16 + 0.2 * spent), 9, scrap.turn + 0.2, inks(spent < 0.4 ? "cream" : "key"));
      return;
    }
    context.fillStyle = inks(scrap.ink, kind === "dust" ? 0.6 : 1);
    context.beginPath();
    if (kind === "sweat") {
      // A drop, tail along its path, thinning as it goes.
      const speed = Math.hypot(scrap.vx, scrap.vy) || 1;
      const ux = scrap.vx / speed;
      const uy = scrap.vy / speed;
      const wide = size * 0.42 * (1 - spent * 0.7);
      const tail = size + speed * 0.035;
      context.moveTo(x - ux * tail, y - uy * tail);
      context.lineTo(x - uy * wide, y + ux * wide);
      context.lineTo(x + ux * wide * 1.3, y + uy * wide * 1.3);
      context.lineTo(x + uy * wide, y - ux * wide);
    } else if (kind === "paper") {
      // Flutter: the scrap foreshortens as it tumbles.
      const flat = Math.cos(scrap.age * 7 + scrap.turn) * size * (spent > 0.85 ? (1 - spent) / 0.15 : 1);
      const cos = Math.cos(scrap.turn);
      const sin = Math.sin(scrap.turn);
      context.moveTo(x - cos * size - sin * flat, y - sin * size + cos * flat);
      context.lineTo(x + cos * size * 0.8 - sin * flat * 0.7, y + sin * size * 0.8 + cos * flat * 0.7);
      context.lineTo(x + cos * size + sin * flat, y + sin * size - cos * flat);
      context.lineTo(x - cos * size * 0.7 + sin * flat * 0.8, y - sin * size * 0.7 - cos * flat * 0.8);
    } else if (kind === "dust") {
      const puff = size * (1 + spent * 3) * (1 - spent * spent);
      context.ellipse(x, y, puff, puff * 0.5, 0, 0, Math.PI * 2);
    } else {
      const radius = size * (1 - spent * spent);
      context.ellipse(x, y, radius * 1.25, radius, scrap.turn, 0, Math.PI * 2);
    }
    context.fill();
  }

  return {
    handle(event, contact) {
      if (reducedMotion) return;
      if (event.type === "counter") {
        const perfect = event.quality === "perfect";
        impact(contact, 1, perfect ? "gold" : "red", perfect ? 1.35 : 1);
      } else if (event.type === "follow-up") {
        const crisp = event.quality === "perfect";
        impact(contact, 1, crisp ? "gold" : "red", event.name ? 1.5 : event.finish ? 1.2 : crisp ? 0.95 : 0.8);
      } else if (event.type === "hit") {
        impact(contact, -1, "red", 1.15);
      } else if (event.type === "dodge") {
        // Boots scuff the canvas.
        for (let i = 0; i < 5; i++) {
          throwScrap("dust", "cream", { x: WORLD.playerX + between(-50, 50), y: WORLD.floor + 4 }, between(-2.6, -0.5), between(20, 90), between(5, 10), between(0.35, 0.6));
        }
      }
    },
    land,
    update(dt) {
      for (const scrap of pool) {
        if (scrap.age >= scrap.life) continue;
        scrap.age += dt;
        const drag = Math.exp(-DRAG[scrap.kind] * dt);
        scrap.vx *= drag;
        scrap.vy = (scrap.vy + GRAVITY[scrap.kind] * dt) * drag;
        scrap.x += scrap.vx * dt;
        scrap.y += scrap.vy * dt;
        scrap.turn += scrap.spin * dt;
      }
    },
    drawBehind(context) {
      for (const scrap of pool) if (scrap.age < scrap.life && isBehind(scrap)) drawScrap(context, scrap);
    },
    drawFront(context) {
      for (const scrap of pool) if (scrap.age < scrap.life && !isBehind(scrap)) drawScrap(context, scrap);
    },
  };
}
