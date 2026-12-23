import { canFollowUp, type Defense, type GameState } from "../combat.ts";
import { T } from "../tuning.ts";
import { createArena } from "./arena.ts";
import { createCue } from "./cue.ts";
import { createEffects } from "./effects.ts";
import { LANDING } from "./fighter-moves.ts";
import { createFighters } from "./fighters.ts";
import { flatInks, flatLight, plateInks, plateLight, type Inks } from "./inks.ts";
import { approach, fit, FOCUS, layerView, type Camera, type View } from "./layout.ts";
import { createPress, type Press, type Pull } from "./print.ts";
import { WORLD, type FightScene, type Mode } from "./world.ts";

const MAX_RATIO = 2;
/**
 * CSS px between halftone dots: visible as print, fine enough to keep a face.
 * Small pictures get a slightly finer screen, as they would from a real printer.
 */
const pitchFor = (scale: number) => Math.min(6, Math.max(3.8, 2.8 + scale * 1.5));
/**
 * Chrome draws the plate and hands it to the press on the GPU, in about 2 ms.
 * Browsers that do either in memory get a smaller plate until a frame fits: the
 * press recuts every edge at full size, so the loss is hard to see. A dropped
 * frame is not.
 */
const FRAME_BUDGET_MS = 8;
const FRAME_SAMPLES = 20;
const SMALLEST_PLATE = 0.4;
/** World units beyond the action box that let the camera move as far as it likes. */
const ROOM_TO_MOVE = 300;
/** Side margin inside a cropped picture, as a share of its width. */
const PICTURE_AIR = 0.04;
/** Per second. The same settle for every change of framing. */
const REFRAME_RATE = 5;
/** The souvenir is composed at this size, then printed as large as it is asked for. */
const PORTRAIT_SCALE = 1.4;
/** The part of the ring the souvenir frames, in world units. */
const PORTRAIT_BOX = { left: 215, right: 785, top: 148, bottom: 574 };

/** The camera goes a little with the player while the opening is live. */
const LEAN: Record<Defense, readonly [number, number]> = { left: [-16, 0], right: [14, 0], duck: [0, 12] };
const LEVEL = [0, 0] as const;

/** A damped spring, integrated in small steps so a slow frame cannot explode it. */
interface Spring { value: number; velocity: number }
function settle(spring: Spring, target: number, stiffness: number, damping: number, dt: number): void {
  for (let left = dt; left > 0; left -= 1 / 120) {
    const step = Math.min(left, 1 / 120);
    spring.velocity += ((target - spring.value) * stiffness - spring.velocity * damping) * step;
    spring.value += spring.velocity * step;
  }
}

export function createScene(canvas: HTMLCanvasElement, reducedMotion: boolean): FightScene | null {
  const press = createPress(canvas);
  // With a press, drawing happens on a separate plate; without one the page's
  // canvas is the plate, shown as it is in flat colour.
  const plate = press ? document.createElement("canvas") : canvas;
  const found = plate.getContext("2d", { alpha: false });
  if (!found) return null;
  const context: CanvasRenderingContext2D = found;
  const inks: Inks = press ? plateInks() : flatInks();

  const fighters = createFighters(reducedMotion);
  const arena = createArena(inks, press ? plateLight : flatLight(inks), reducedMotion);
  const effects = createEffects(inks, reducedMotion);
  const cue = createCue(inks, reducedMotion);
  let replay: { fighters: typeof fighters; effects: typeof effects } | null = null;

  let mode: Mode = "title";
  let width = 1;
  let height = 1;
  let ratio = 1;
  /** Size of the plate against the sheet it is printed on. */
  let plateSize = 1;
  let quickest = Infinity;
  let frames = 0;
  /** 0 when the frame is as tight as the action box, 1 when the camera can move freely. */
  let room = 1;
  let framed = false;
  let landed = false;
  const base: View = { scale: 1, x: 0, y: 0 };
  let target: View = { scale: 1, x: 0, y: 0 };
  const view: View = { scale: 1, x: 0, y: 0 };
  const camera: Camera = { x: 0, y: 0, zoom: 1 };
  const panX: Spring = { value: 0, velocity: 0 };
  const panY: Spring = { value: 0, velocity: 0 };
  const zoom: Spring = { value: 1, velocity: 0 };
  const slip: Spring = { value: 0, velocity: 0 };
  const focus: Spring = { value: 0, velocity: 0 };
  const pull: Pull = { slipX: 0, slipY: 0, heat: 0, focus: 0, spotX: 0, spotY: 0, spotRadius: 1 };

  const stage = document.getElementById("stage");

  function sizePlate(): void {
    const w = Math.round(width * ratio * plateSize);
    const h = Math.round(height * ratio * plateSize);
    if (plate.width !== w) plate.width = w;
    if (plate.height !== h) plate.height = h;
  }

  /**
   * Judged by the quickest frame in a run, so a busy moment elsewhere cannot cost
   * the picture anything. The slow part goes with area, hence the square root.
   */
  function weighFrame(ms: number): void {
    quickest = Math.min(quickest, ms);
    if (++frames < FRAME_SAMPLES) return;
    const cost = quickest;
    quickest = Infinity;
    frames = 0;
    if (cost <= FRAME_BUDGET_MS || plateSize === SMALLEST_PLATE) return;
    plateSize = Math.max(SMALLEST_PLATE, plateSize * Math.sqrt(FRAME_BUDGET_MS / cost));
    sizePlate();
  }

  function measure(): void {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
    sizePlate();
    const box = stage?.getBoundingClientRect() ?? new DOMRect();
    // Outside a bout the page crops the picture to the stage, so leave air inside it.
    const cropped = mode === "title" || mode === "over";
    const air = cropped ? box.width * PICTURE_AIR : 0;
    target = fit({ x: box.x + air, y: box.y, width: box.width - air * 2, height: box.height }, { width, height });
    const spare = (cropped ? box.width : width) / target.scale - (WORLD.action.right - WORLD.action.left);
    room = Math.min(1, Math.max(0, spare / ROOM_TO_MOVE));
    press?.resize(width, height, ratio, pitchFor(target.scale));
    // Only a change of mode is worth watching; a resize should simply be right.
    if (!framed || reducedMotion || replay) Object.assign(base, target);
    framed = true;
    arena.prepare(target.scale * ratio);
  }

  function resize(): void {
    framed = false;
    plateSize = 1;
    measure();
  }
  resize();
  window.addEventListener("resize", resize);
  if (stage) new ResizeObserver(measure).observe(stage);

  /** Draws the whole picture onto a plate of any size, framed by `frame`. */
  function compose(on: CanvasRenderingContext2D, frame: View, move: Camera, scale: number, state: GameState, live: boolean): void {
    const useLayer = (depth: number) => {
      layerView(frame, move, depth, view);
      on.setTransform(view.scale * scale, 0, 0, view.scale * scale, view.x * scale, view.y * scale);
    };
    on.setTransform(1, 0, 0, 1, 0, 0);
    on.fillStyle = inks("key");
    on.fillRect(0, 0, on.canvas.width, on.canvas.height);
    arena.drawBack(on, useLayer);
    useLayer(1);
    // Printing a souvenir during playback still uses the final bell.
    const cast = live && replay ? replay.fighters : fighters;
    const marks = live && replay ? replay.effects : effects;
    marks.drawBehind(on);
    cast.draw(on, inks, state);
    marks.drawFront(on);
    // The souvenir is only the fighters: nobody in front of them, no instructions.
    if (live) arena.drawFront(on, useLayer);
    if (live && (mode === "bout" || mode === "paused")) {
      // Fixed to the page, so the camera can kick without blurring the read.
      useLayer(0);
      cue.draw(on, state);
    }
    useLayer(1);
  }

  function pullFrom(on: Press, from: HTMLCanvasElement, light: number, heat: number): void {
    pull.slipX = 0.7 + heat * 0.9 + slip.value;
    pull.slipY = -0.5 - heat * 0.5 - slip.value * 0.45;
    pull.heat = heat;
    pull.focus = light;
    pull.spotX = view.x + FOCUS.x * view.scale;
    pull.spotY = view.y + FOCUS.y * view.scale;
    pull.spotRadius = 330 * view.scale;
    on.print(from, pull);
  }

  return {
    setMode(next) {
      mode = next;
      // One slow spell should not cost the rest of the visit. A second look is cheap on the card.
      if (next === "over") plateSize = 1;
      // The stage moves with body[data-mode], which may only change after this call.
      requestAnimationFrame(measure);
    },
    setReplay(active) {
      replay = active ? { fighters: createFighters(reducedMotion), effects: createEffects(inks, reducedMotion) } : null;
      // In phone landscape the results have to make room for the replay first.
      if (active) requestAnimationFrame(measure);
    },
    clearApron: arena.clearApron,
    handle(event, state) {
      if (replay) {
        replay.fighters.handle(event, state);
        replay.effects.handle(event, replay.fighters.contact());
        return;
      }
      fighters.handle(event, state);
      arena.handle(event);
      effects.handle(event, fighters.contact());
      cue.handle(event);
      if (reducedMotion) return;
      // A tight frame would lose the fighters off its edge, so it is jolted less.
      const reach = 0.3 + 0.7 * room;
      if (event.type === "counter") {
        const force = event.quality === "perfect" ? 1.5 : 1;
        panX.velocity += 420 * force * reach;
        panY.velocity -= 160 * force * reach;
        zoom.velocity += 0.7 * force * reach;
        slip.velocity += 130 * force;
      } else if (event.type === "follow-up") {
        const force = event.name ? 1.7 : event.finish ? 1.3 : event.quality === "perfect" ? 0.8 : 0.55;
        // Up with the head shots, down with the body.
        panX.velocity += 340 * force * reach;
        panY.velocity += (event.punch === "duck" ? 190 : -130) * force * reach;
        zoom.velocity += 0.6 * force * reach;
        slip.velocity += 120 * force;
      } else if (event.type === "hit") {
        panX.velocity -= 620 * reach;
        panY.velocity += 260 * reach;
        zoom.velocity += 0.9 * reach;
        slip.velocity += 260;
      } else if (event.type === "knockdown") {
        slip.velocity += 320;
      }
    },
    update(dt, actorDt, state) {
      if (replay) {
        replay.fighters.update(actorDt, state);
        replay.effects.update(dt);
        return;
      }
      fighters.update(actorDt, state);
      arena.update(dt, state);
      effects.update(dt);
      cue.update(dt, state);

      const opening = state.phase === "counter";
      // The house also goes dark when nobody is fighting.
      const light = opening || canFollowUp(state) || mode === "over" || mode === "paused" ? 1 : 0;
      if (reducedMotion) {
        focus.value = light;
        return;
      }
      approach(base, target, REFRAME_RATE, dt);
      const down = state.phase === "knockdown" && T.KNOCKDOWN_SECONDS - state.phaseTime >= LANDING;
      if (down && !landed) {
        effects.land();
        panY.velocity -= 420 * (0.3 + 0.7 * room);
        slip.velocity += 160;
      }
      landed = down;
      if (state.phase === "knockdown") {
        // With room, push in on whoever fell. Without, pull back until both fit.
        settle(panX, 24 + 36 * room, 260, 17, dt);
        settle(panY, 34 * room, 260, 17, dt);
        settle(zoom, 0.88 + 0.22 * room, 120, 16, dt);
      } else {
        const [leanX, leanY] = opening ? LEAN[state.attack.defense] : LEVEL;
        settle(panX, leanX * room, 260, 17, dt);
        settle(panY, leanY * room, 260, 17, dt);
        // Every punch of a combination draws the house a little closer.
        const closer = opening ? 0.05 : canFollowUp(state) ? 0.03 * state.combo.length : 0;
        settle(zoom, 1 + closer * room, 120, 16, dt);
      }
      settle(slip, 0, 420, 16, dt);
      settle(focus, light, 220, 30, dt);
      camera.x = panX.value;
      camera.y = panY.value;
      camera.zoom = zoom.value;
    },
    render(state) {
      // Moving to a denser screen need not fire a resize.
      if (Math.min(window.devicePixelRatio || 1, MAX_RATIO) !== ratio) resize();
      const start = performance.now();
      compose(context, base, camera, ratio * plateSize, state, true);
      if (!press) return;
      pullFrom(press, plate, focus.value, reducedMotion ? 0 : state.heat);
      weighFrame(performance.now() - start);
    },
    portrait(portraitWidth, portraitHeight, state) {
      const sheet = document.createElement("canvas");
      sheet.width = portraitWidth;
      sheet.height = portraitHeight;
      const on = sheet.getContext("2d", { alpha: false });
      if (!on) return null;
      const { left, right, top, bottom } = PORTRAIT_BOX;
      const pixels = Math.min(portraitWidth / (right - left), portraitHeight / (bottom - top));
      const scale = pixels / PORTRAIT_SCALE;
      const frame: View = {
        scale: PORTRAIT_SCALE,
        x: portraitWidth / scale / 2 - ((left + right) / 2) * PORTRAIT_SCALE,
        y: portraitHeight / scale / 2 - ((top + bottom) / 2) * PORTRAIT_SCALE,
      };
      compose(on, frame, { x: 0, y: 0, zoom: 1 }, scale, state, false);
      if (!press) return sheet;
      const proof = document.createElement("canvas");
      const proofPress = createPress(proof);
      if (!proofPress) return null;
      proofPress.resize(portraitWidth / scale, portraitHeight / scale, scale, pitchFor(PORTRAIT_SCALE));
      pullFrom(proofPress, sheet, 0, state.heat);
      // Copied off at once: a WebGL canvas forgets its picture after this task.
      on.setTransform(1, 0, 0, 1, 0, 0);
      on.drawImage(proof, 0, 0, portraitWidth, portraitHeight);
      proofPress.dispose();
      return sheet;
    },
  };
}
