import { WORLD, type Point } from "./world.ts";

export interface Rect { x: number; y: number; width: number; height: number }
export interface Size { width: number; height: number }

/** screen = world * scale + (x, y), in CSS pixels. */
export interface View { scale: number; x: number; y: number }

const ACTION_W = WORLD.action.right - WORLD.action.left;
const ACTION_H = WORLD.action.bottom - WORLD.action.top;
/** How far the painted set runs sideways: past the edge of any screen, however the camera moves. */
export const SET = { left: -3000, width: 7000 } as const;
/** What the camera leans around when it moves: chest height, between the fighters. */
export const FOCUS: Point = { x: (WORLD.action.left + WORLD.action.right) / 2, y: 340 };

/**
 * Centres the action box in the stage at the largest size that shows all of
 * it. A stage that has not been laid out yet falls back to the whole viewport.
 */
export function fit(stage: Rect, viewport: Size): View {
  const laidOut = stage.width > 1 && stage.height > 1;
  const box = laidOut ? stage : { x: 0, y: 0, ...viewport };
  const scale = Math.min(box.width / ACTION_W, box.height / ACTION_H);
  return {
    scale,
    x: box.x + (box.width - ACTION_W * scale) / 2 - WORLD.action.left * scale,
    y: box.y + (box.height - ACTION_H * scale) / 2 - WORLD.action.top * scale,
  };
}

/** Eases one view toward another. Frame-rate independent; `rate` is per second. */
export function approach(view: View, target: View, rate: number, dt: number): void {
  const amount = 1 - Math.exp(-rate * dt);
  view.scale += (target.scale - view.scale) * amount;
  view.x += (target.x - view.x) * amount;
  view.y += (target.y - view.y) * amount;
}

/** How far the operator has moved off the fitted view, in world units. */
export interface Camera { x: number; y: number; zoom: number }

/**
 * The view of a layer at a given depth: 1 is the ring itself, 0 is so far away
 * that camera moves never reach it, above 1 is in front of the ring.
 */
export function layerView(base: View, camera: Camera, depth: number, out: View): View {
  const zoom = 1 + (camera.zoom - 1) * depth;
  const anchorX = FOCUS.x * base.scale + base.x;
  const anchorY = FOCUS.y * base.scale + base.y;
  out.scale = base.scale * zoom;
  out.x = anchorX - (FOCUS.x + camera.x * depth) * out.scale;
  out.y = anchorY - (FOCUS.y + camera.y * depth) * out.scale;
  return out;
}
