import type { CombatEvent, GameState } from "../combat.ts";
import { cutStrip, FLASHGUN, photographer, STRIP_BOTTOM, STRIP_TOP, STRIP_W } from "./crowd.ts";
import { sheer, type HouseLight, type Inks } from "./inks.ts";
import { SET } from "./layout.ts";
import { displayFace } from "./lettering.ts";
import { star } from "./shapes.ts";
import { WORLD } from "./world.ts";

type Context = CanvasRenderingContext2D;
type UseLayer = (depth: number) => void;

export interface Arena {
  /** Re-cuts the pre-drawn strips when the size of a world unit changes. */
  prepare(pixelScale: number): void;
  update(dt: number, state: GameState): void;
  handle(event: CombatEvent): void;
  clearApron(covered: boolean): void;
  drawBack(context: Context, useLayer: UseLayer): void;
  drawFront(context: Context, useLayer: UseLayer): void;
}

const CENTRE = WORLD.width / 2;

/** The ring floor, a trapezoid seen from a ringside seat. */
const RING = { backY: 468, frontY: 578, backLeft: 118, backRight: 882, frontLeft: -60, frontRight: 1060 };
const APRON_BOTTOM = 700;
/** How far a photographer drops to be out of the picture. */
const DUCK = 130;
const ROPE_Y = [306, 361, 416];
const POST_TOP = 284;
/** The corner posts on our side stand out past the frame; only wide screens see them. */
const NEAR_POST = { x: 572, top: 232, y: [262, 358, 454] };

/** Back to front. `y` is where the shoulders sit, `depth` drives the parallax. */
const ROWS = [
  { y: 236, depth: 0.3, size: 0.4, smoke: 0.3 },
  { y: 282, depth: 0.4, size: 0.56, smoke: 0.32 },
  { y: 340, depth: 0.52, size: 0.76, smoke: 0.34 },
  { y: 414, depth: 0.66, size: 1.02, smoke: 0.22 },
];
/** The seats between us and the ring, seen from behind. Only tall screens see them. */
const FRONT_ROWS = [
  { y: 756, depth: 1.25, size: 1.2, smoke: 0.2 },
  { y: 880, depth: 1.4, size: 1.6, smoke: 0.14 },
];
const LAMPS = [230, 410, 590, 770];

/** Three pops a second is the most anyone should be shown; this stays under. */
export const FLASH_GAP = 0.42;
const FLASH_SECONDS = 0.12;

const ROPE_NODES = 17;

/** A rope as a row of beads: pluck it anywhere and the wave runs to the posts and back. */
function createRope() {
  const offset = new Float32Array(ROPE_NODES);
  const speed = new Float32Array(ROPE_NODES);
  return {
    offset,
    pluck(at: number, force: number) {
      for (let i = 1; i < ROPE_NODES - 1; i++) {
        const away = i / (ROPE_NODES - 1) - at;
        speed[i] += force * Math.exp(-away * away * 40);
      }
    },
    update(dt: number) {
      for (let left = dt; left > 0; left -= 1 / 120) {
        const step = Math.min(left, 1 / 120);
        for (let i = 1; i < ROPE_NODES - 1; i++) {
          const pull = (offset[i - 1] + offset[i + 1] - 2 * offset[i]) * 3200 - offset[i] * 60;
          speed[i] += (pull - speed[i] * 4.5) * step;
        }
        for (let i = 1; i < ROPE_NODES - 1; i++) offset[i] += speed[i] * step;
      }
    },
  };
}

export function createArena(inks: Inks, light: HouseLight, reducedMotion: boolean): Arena {
  let strips: { row: (typeof ROWS)[number]; seated: ImageBitmap[]; cheering: ImageBitmap | null }[] = [];
  let cutAt = 0;
  let apronCovered = false;
  let ducked = 0;
  let clock = 0;
  let heat = 0;
  let cheer = 0;
  let cheerTarget = 0;
  const ropes = ROPE_Y.map(createRope);
  const lettering = displayFace();
  const flash = { x: 0, y: 0, size: 1, age: FLASH_SECONDS, wait: 1, queued: 0 };

  // Gradients live in world units, so one of each lasts the whole session.
  const paint = document.createElement("canvas").getContext("2d")!;
  const down = (top: number, bottom: number, stops: readonly [number, string][]) => {
    const gradient = paint.createLinearGradient(0, top, 0, bottom);
    for (const [at, style] of stops) gradient.addColorStop(at, style);
    return gradient;
  };
  const haze = down(50, 420, [[0, light.smoke(0)], [0.45, light.smoke(0.3)], [1, light.smoke(0.3)]]);
  const beam = down(30, 480, [[0, inks("cream", 0.2)], [0.5, inks("cream", 0.05)], [1, inks("cream", 0.015)]]);
  const floor = paint.createRadialGradient(CENTRE, 520, 60, CENTRE, 520, 620);
  floor.addColorStop(0, inks("cream", 0.42));
  floor.addColorStop(0.6, inks("cream", 0.26));
  floor.addColorStop(1, inks("cream", 0.12));

  // The house goes dark behind the fighters, so they always stand clear of it.
  const hush = paint.createRadialGradient(CENTRE, 360, 120, CENTRE, 360, 430);
  hush.addColorStop(0, sheer(inks("key"), 0.62));
  hush.addColorStop(0.55, sheer(inks("key"), 0.5));
  hush.addColorStop(1, sheer(inks("key"), 0));
  const aisle = down(415, RING.backY, [[0, sheer(inks("key"), 0)], [1, inks("key")]]);
  const footlights = down(780, 920, [[0, sheer(inks("key"), 0)], [1, inks("key")]]);

  function pluckAll(at: number, force: number): void {
    if (!reducedMotion) ropes.forEach((rope, index) => rope.pluck(at, force * (1 - index * 0.22)));
  }

  function drawStrip(context: Context, strip: ImageBitmap, y: number, size: number, shift: number): void {
    const top = y - STRIP_TOP * size;
    const height = (STRIP_TOP + STRIP_BOTTOM) * size;
    // Which repeats are on screen comes from the transform the camera has set.
    const matrix = context.getTransform();
    if (top * matrix.d + matrix.f > context.canvas.height) return;
    const left = -matrix.e / matrix.a;
    const right = left + context.canvas.width / matrix.a;
    for (let x = Math.floor((left - shift) / STRIP_W) * STRIP_W + shift; x < right; x += STRIP_W) {
      context.drawImage(strip, x, top, STRIP_W, height);
    }
  }

  function drawRow(context: Context, index: number): void {
    const { row, seated, cheering } = strips[index];
    const stagger = index * 173;
    if (cheering && cheer > 0.02) {
      const jump = Math.abs(Math.sin(clock * 7 + index)) * 7 * cheer;
      drawStrip(context, cheering, row.y + ((1 - cheer) * 70 - jump) * row.size, row.size, stagger - 40);
    }
    seated.forEach((strip, half) => {
      const sway = Math.sin(clock * (1.5 + index * 0.13) + index * 1.7 + half * 2.6) * (1.2 + heat * 5) * row.size;
      drawStrip(context, strip, row.y + sway, row.size, stagger);
    });
  }

  /** The rig hangs on two cables and carries the four cones that light the ring. */
  function drawLamps(context: Context): void {
    context.fillStyle = beam;
    context.globalCompositeOperation = "lighter";
    for (const x of LAMPS) {
      const lean = (x - CENTRE) * 0.12;
      context.beginPath();
      context.moveTo(x - 24, 52);
      context.lineTo(x + 24, 52);
      context.lineTo(x + 215 - lean, 480);
      context.lineTo(x - 215 - lean, 480);
      context.fill();
    }
    context.globalCompositeOperation = "source-over";
    context.fillStyle = inks("cream", 0.5);
    context.fillRect(300, -900, 3, 880);
    context.fillRect(697, -900, 3, 880);
    for (const x of LAMPS) context.fillRect(x - 2, -15, 4, 22);
    context.fillStyle = inks("red");
    context.fillRect(170, -26, 660, 11);
    for (const x of LAMPS) {
      context.beginPath();
      context.moveTo(x - 9, 4);
      context.lineTo(x + 9, 4);
      context.lineTo(x + 36, 46);
      context.lineTo(x - 36, 46);
      context.fill();
    }
    context.fillStyle = inks("cream");
    for (const x of LAMPS) {
      context.beginPath();
      context.ellipse(x, 47, 34, 7, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawRopes(context: Context): void {
    const { backLeft, backRight } = RING;
    const step = (backRight - backLeft) / (ROPE_NODES - 1);
    context.strokeStyle = inks("cream", 0.62);
    ROPE_Y.forEach((y, index) => {
      const { offset } = ropes[index];
      // The side ropes run out past us to the near corner posts.
      const nearY = NEAR_POST.y[index];
      context.lineWidth = 6.5;
      for (const [far, near] of [[backLeft, CENTRE - NEAR_POST.x], [backRight, CENTRE + NEAR_POST.x]]) {
        context.beginPath();
        context.moveTo(far, y);
        context.quadraticCurveTo((far + near) / 2, (y + nearY) / 2 + 9 + offset[8] * 0.4, near, nearY);
        context.stroke();
      }
      const height = (i: number) => {
        const along = i / (ROPE_NODES - 1);
        return y + 4 * along * (1 - along) * 7 + offset[i];
      };
      context.lineWidth = 4.6;
      context.beginPath();
      context.moveTo(backLeft, y);
      for (let i = 1; i < ROPE_NODES - 1; i++) {
        const x = backLeft + i * step;
        context.quadraticCurveTo(x, height(i), x + step / 2, (height(i) + height(i + 1)) / 2);
      }
      context.lineTo(backRight, y);
      context.stroke();
    });
  }

  function drawPost(context: Context, x: number, top: number, bottom: number, thick: number, pads: readonly number[]): void {
    const inward = x < CENTRE ? 1 : -1;
    context.fillStyle = inks("key");
    context.fillRect(x - thick * 0.75, top - 6, thick * 1.5, bottom - top + 10);
    context.fillStyle = inks("red");
    context.fillRect(x - thick / 2, top, thick, bottom - top);
    context.fillStyle = inks("cream");
    context.fillRect(x - thick * 0.65, top - thick * 0.45, thick * 1.3, thick * 0.5);
    for (const y of pads) {
      context.fillRect(x + inward * thick * 0.65 - thick * 0.3, y - thick * 0.45, thick * 0.6, thick * 0.9);
    }
  }

  function drawRing(context: Context): void {
    const { backY, frontY, backLeft, backRight, frontLeft, frontRight } = RING;
    context.fillStyle = inks("key");
    context.fillRect(SET.left, backY, SET.width, 2000);
    context.fillStyle = floor;
    context.beginPath();
    context.moveTo(backLeft, backY);
    context.lineTo(backRight, backY);
    context.lineTo(frontRight, frontY);
    context.lineTo(frontLeft, frontY);
    context.fill();
    context.fillStyle = inks("cream");
    context.fillRect(frontLeft, frontY, frontRight - frontLeft, 6);
    context.fillStyle = inks("red");
    context.fillRect(frontLeft, frontY + 10, frontRight - frontLeft, APRON_BOTTOM - frontY - 10);
    drawApronLettering(context);
  }

  /** Bill lettering across the apron, in the page's display face once it has arrived. */
  function drawApronLettering(context: Context): void {
    const y = RING.frontY + 40;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = inks("cream");
    context.font = `52px ${lettering}`;
    context.fillText("COUNTER", CENTRE, y);
    context.font = `30px ${lettering}`;
    context.fillText("READ IT", CENTRE - 190, y);
    context.fillText("ANSWER IT", CENTRE + 190, y);
    for (const side of [-1, 1]) {
      star(context, CENTRE + side * 112, y - 1, 10, 4.2, 5, -Math.PI / 2, inks("cream"));
      star(context, CENTRE + side * 275, y - 1, 10, 4.2, 5, -Math.PI / 2, inks("cream"));
    }
  }

  return {
    prepare(pixelScale) {
      // Cut edges are re-sharpened by the press, so the strips do not need
      // every pixel, and small resizes do not need new ones.
      const wanted = Math.min(2.5, Math.max(0.5, Math.round(pixelScale * 4) / 4));
      if (wanted === cutAt) return;
      cutAt = wanted;
      strips = [...ROWS, ...FRONT_ROWS].map((row, index) => {
        const inHouse = index < ROWS.length;
        const smoke = inHouse ? light.smoke : (density: number) => inks("cream", density);
        const cut = (half: 0 | 1, cheering: number) =>
          cutStrip({ ...row, seed: 40 + index * 7 + half, cheering, half }, inks, smoke, cutAt);
        return { row, seated: [cut(0, 0), cut(1, 0.03)], cheering: inHouse ? cut(0, 1) : null };
      });
    },
    update(dt, state) {
      if (reducedMotion) return;
      ducked += (Number(apronCovered) - ducked) * Math.min(1, dt * 14);
      clock += dt;
      heat += (state.heat - heat) * Math.min(1, dt * 2);
      if (state.phase !== "knockdown") cheerTarget = Math.max(0, heat - 0.55) * 0.5;
      cheer += (cheerTarget - cheer) * Math.min(1, dt * (cheerTarget > cheer ? 9 : 2.5));
      for (const rope of ropes) rope.update(dt);
      flash.age += dt;
      flash.wait -= dt;
      if (flash.wait > 0) return;
      if (flash.queued > 0) flash.queued--;
      else if (Math.random() > 0.25 + heat * 0.5) {
        flash.wait = 0.9;
        return;
      }
      flash.age = 0;
      flash.wait = FLASH_GAP + (flash.queued > 0 ? 0 : 0.8 + Math.random() * 2);
      // Never behind the fighters: only out to the sides of the ring.
      flash.x = CENTRE + (Math.random() < 0.5 ? -1 : 1) * (250 + Math.random() * 260);
      flash.y = 220 + Math.random() * 130;
      flash.size = 0.7 + Math.random() * 0.6;
    },
    clearApron(covered) {
      apronCovered = covered;
      if (reducedMotion) ducked = Number(covered);
    },
    handle(event) {
      if (event.type === "counter") pluckAll(0.86, event.quality === "perfect" ? 420 : 260);
      if (event.type === "follow-up") pluckAll(0.86, event.finish ? 460 : 170);
      if (event.type === "hit") pluckAll(0.2, 520);
      if (event.type === "knockdown") {
        pluckAll(0.8, 900);
        cheerTarget = 1;
        flash.queued = 4;
        flash.wait = 0.2;
      }
    },
    drawBack(context, useLayer) {
      useLayer(0.2);
      context.fillStyle = haze;
      context.fillRect(SET.left, 50, SET.width, 370);
      for (let index = 0; index < ROWS.length; index++) {
        useLayer(ROWS[index].depth);
        drawRow(context, index);
        if (index === 1 && flash.age < FLASH_SECONDS) {
          const size = flash.size * (1 - (flash.age / FLASH_SECONDS) * 0.5);
          star(context, flash.x, flash.y, 34 * size, 8 * size, 4, 0.2, inks("cream"));
        }
      }
      useLayer(0.75);
      context.globalCompositeOperation = "multiply";
      context.fillStyle = light.wash(heat);
      context.fillRect(SET.left, 0, SET.width, 560);
      context.globalCompositeOperation = "source-over";
      // Except when somebody goes down, and the whole house gets up to look.
      context.globalAlpha = 1 - 0.6 * cheer;
      context.fillStyle = hush;
      context.fillRect(SET.left, 60, SET.width, 440);
      context.globalAlpha = 1;
      context.fillStyle = aisle;
      context.fillRect(SET.left, 415, SET.width, 100);
      drawLamps(context);
      useLayer(1);
      drawRing(context);
      drawPost(context, RING.backLeft, POST_TOP, RING.backY + 6, 20, ROPE_Y);
      drawPost(context, RING.backRight, POST_TOP, RING.backY + 6, 20, ROPE_Y);
      drawRopes(context);
      drawPost(context, CENTRE - NEAR_POST.x, NEAR_POST.top, APRON_BOTTOM, 34, NEAR_POST.y);
      drawPost(context, CENTRE + NEAR_POST.x, NEAR_POST.top, APRON_BOTTOM, 34, NEAR_POST.y);
    },
    drawFront(context, useLayer) {
      for (const [index, row] of FRONT_ROWS.entries()) {
        useLayer(row.depth);
        drawRow(context, ROWS.length + index);
      }
      context.fillStyle = footlights;
      context.fillRect(SET.left, 780, SET.width, 2000);
      useLayer(1.2);
      context.fillStyle = inks("key");
      for (const side of [-1, 1]) {
        context.save();
        context.translate(CENTRE + side * 418, 640 + ducked * DUCK);
        context.scale(-side, 1);
        photographer(context);
        // The inside of the reflector, catching the ring lights.
        context.fillStyle = inks("cream", 0.3);
        context.beginPath();
        context.arc(FLASHGUN.x, FLASHGUN.y, 17, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = inks("key");
        context.restore();
      }
    },
  };
}
