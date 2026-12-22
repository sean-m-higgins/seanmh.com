import { newBout } from "../scripts/game/combat.ts";
import { createFighters } from "../scripts/game/render/fighters.ts";
import type { Ink } from "../scripts/game/render/inks.ts";
import { WORLD } from "../scripts/game/render/world.ts";

/**
 * Runs at build time only. The fighters draw themselves into a stand-in canvas
 * that writes SVG, so the still that shows before the game loads (and when it
 * cannot) is drawn by the same code as the game and can never drift from it.
 */

const PLATES: Record<Ink, string> = { red: "#d33e2d", cream: "#f2e8d5", gold: "#ffd166", key: "#17130f" };
/** Tints that get their own halftone screen. Anything denser than the last prints solid. */
const TINTS = [0.2, 0.4, 0.6, 0.8] as const;
const SOLID = 0.88;
const DOT_PITCH = 6;
/** In world units, where a fighter is about 400 tall. */
const SHORTEST_CURVE = 3;

/** Screens are turned to a different angle per ink, as on a real press. */
export const SCREENS = (["red", "cream"] as const).flatMap((plate) => TINTS.map((tint) => ({
  id: `${plate}-${tint * 10}`,
  colour: PLATES[plate],
  pitch: DOT_PITCH,
  angle: plate === "red" ? 15 : 45,
  radius: Math.round(DOT_PITCH * Math.sqrt(tint / Math.PI) * 100) / 100,
})));

function screen(ink: Ink, density = 1): string {
  if (ink === "key" || ink === "gold" || density > SOLID) return PLATES[ink];
  const tint = TINTS.reduce((best, step) => (Math.abs(step - density) < Math.abs(best - density) ? step : best));
  return `url(#${ink}-${tint * 10})`;
}

type Matrix = readonly [number, number, number, number, number, number];

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Node has no Path2D; all this one has to do is remember what it was cut from. */
class Stencil {
  readonly source: string;
  constructor(source = "") { this.source = source; }
}

/** The few parts of a 2D context the fighters use, writing SVG paths with every transform baked in. */
class SvgPen {
  fillStyle = "";
  strokeStyle = "";
  lineWidth = 1;
  lineJoin = "round";
  globalAlpha = 1;
  readonly body: string[] = [];
  readonly clips: string[] = [];
  private path = "";
  private matrix: Matrix = [1, 0, 0, 1, 0, 0];
  private lastX = 0;
  private lastY = 0;
  private clipId = "";
  private readonly stack: object[] = [];

  save(): void {
    const { matrix, clipId, fillStyle, strokeStyle, lineWidth, globalAlpha } = this;
    this.stack.push({ matrix, clipId, fillStyle, strokeStyle, lineWidth, globalAlpha });
  }
  restore(): void { Object.assign(this, this.stack.pop()); }
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    this.matrix = multiply(this.matrix, [a, b, c, d, e, f]);
  }
  translate(x: number, y: number): void { this.transform(1, 0, 0, 1, x, y); }
  scale(x: number, y: number): void { this.transform(x, 0, 0, y, 0, 0); }
  rotate(angle: number): void {
    this.transform(Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0);
  }

  beginPath(): void { this.path = ""; }
  closePath(): void { this.path += "Z"; }
  moveTo(x: number, y: number): void { this.path += `M${this.at(x, y)}`; }
  lineTo(x: number, y: number): void { this.path += `L${this.at(x, y)}`; }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void {
    // Outlines are sampled finely enough to bend in motion. A still can skip most of it.
    if (Math.hypot(x - this.lastX, y - this.lastY) < SHORTEST_CURVE) return;
    this.path += `Q${this.at(cx, cy)} ${this.at(x, y)}`;
  }
  bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number): void {
    this.path += `C${this.at(ax, ay)} ${this.at(bx, by)} ${this.at(x, y)}`;
  }
  /** Always the whole ellipse, which is all the fighters ask for. */
  ellipse(x: number, y: number, rx: number, ry: number, turn: number): void {
    const bend = 0.5523;
    this.save();
    this.translate(x, y);
    this.rotate(turn);
    this.scale(rx, ry);
    this.moveTo(1, 0);
    this.bezierCurveTo(1, bend, bend, 1, 0, 1);
    this.bezierCurveTo(-bend, 1, -1, bend, -1, 0);
    this.bezierCurveTo(-1, -bend, -bend, -1, 0, -1);
    this.bezierCurveTo(bend, -1, 1, -bend, 1, 0);
    this.restore();
    this.closePath();
  }

  fill(stencil?: Path2D): void { this.write(stencil, `fill="${this.fillStyle}"`); }
  stroke(stencil?: Path2D): void {
    const [a, b, c, d] = this.matrix;
    const width = this.lineWidth * Math.sqrt(Math.abs(a * d - b * c));
    this.write(stencil, `stroke="${this.strokeStyle}" stroke-width="${width.toFixed(1)}"`);
  }
  fillRect(x: number, y: number, width: number, height: number): void {
    this.beginPath();
    this.moveTo(x, y);
    this.lineTo(x + width, y);
    this.lineTo(x + width, y + height);
    this.lineTo(x, y + height);
    this.fill();
  }
  clip(stencil?: Path2D): void {
    const id = `clip-${this.clips.length}`;
    this.clips.push(`<clipPath id="${id}"${this.clipping()}><path d="${this.trace(stencil)}"/></clipPath>`);
    this.clipId = id;
  }

  private write(stencil: Path2D | undefined, paint: string): void {
    const d = this.trace(stencil);
    if (!d) return;
    const alpha = this.globalAlpha < 1 ? ` opacity="${this.globalAlpha}"` : "";
    const path = `<path d="${d}"${alpha}${this.clipping()}`;
    // Most shapes are filled and then outlined; one element can be both.
    const last = this.body.at(-1);
    if (last?.startsWith(path) && !last.includes("stroke=") && paint.includes("stroke=")) {
      this.body[this.body.length - 1] = last.replace("/>", ` ${paint}/>`);
    } else {
      this.body.push(`${path} ${paint}/>`);
    }
  }
  private clipping(): string { return this.clipId && ` clip-path="url(#${this.clipId})"`; }
  private at(x: number, y: number): string {
    this.lastX = x;
    this.lastY = y;
    const [a, b, c, d, e, f] = this.matrix;
    return `${Math.round((a * x + c * y + e) * 10) / 10} ${Math.round((b * x + d * y + f) * 10) / 10}`;
  }
  /** Stencils are written with absolute M, L, C, Q and Z only, so their points can simply be moved. */
  private trace(stencil?: Path2D): string {
    if (!stencil) return this.path;
    const { source } = stencil as unknown as Stencil;
    return source.replace(/(-?[\d.]+)[\s,]+(-?[\d.]+)/g, (_, x: string, y: string) => this.at(Number(x), Number(y)));
  }
}

/** The two fighters as SVG: squared up, or after the last bell with the player on one knee. */
export function printStill(moment: "guard" | "beaten", opponent: number): string {
  globalThis.Path2D ??= Stencil as unknown as typeof Path2D;
  const state = newBout(() => 0.5);
  Object.assign(state, { opponent, phase: "recover", phaseTime: 0.4, phaseDuration: 0.4 });
  const fighters = createFighters(true);
  const settle = (seconds: number) => {
    for (let time = 0; time < seconds; time += 1 / 60) fighters.update(1 / 60, state);
  };
  settle(0.5);
  if (moment === "beaten") {
    state.phase = "over";
    fighters.handle({ type: "over" }, state);
    settle(2);
  }
  const pen = new SvgPen();
  fighters.draw(pen as unknown as CanvasRenderingContext2D, screen, state);
  return `<defs>${pen.clips.join("")}</defs>${pen.body.join("")}`;
}

const { left, right, top, bottom } = WORLD.action;
/** The part of the world a still shows: the same box the game frames. */
export const STILL_BOX = `${left} ${top} ${right - left} ${bottom - top}`;
