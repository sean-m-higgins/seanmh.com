import type { Action } from "./combat.ts";

interface Options {
  /** False on menus, where the fight keys belong to the page again. */
  isLive: () => boolean;
  onAction: (action: Action) => void;
  onRestart: () => void;
  onMute: () => void;
  onPause: () => void;
  /** A gamepad's face button away from the fight: press what is on offer. */
  onConfirm: () => void;
}

export interface Input {
  /** Gamepads have no events, so they are read once a frame. */
  poll(): void;
  /** Buzzes the phone, but only for someone who is playing by touch. */
  buzz(pattern: number | number[]): void;
}

const KEYS: Readonly<Record<string, Action>> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowDown: "duck",
  KeyS: "duck",
  Space: "counter",
  KeyJ: "counter",
};

export const keyAction = (code: string): Action | null => KEYS[code] ?? null;

const SWIPE_DISTANCE = 26;
const TAP_MS = 300;

/** The defense a drag amounts to, or null while it is too short or points up. */
export function swipeAction(dx: number, dy: number): Action | null {
  if (Math.hypot(dx, dy) < SWIPE_DISTANCE) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? "left" : "right";
  return dy > 0 ? "duck" : null;
}

export type PadControl = Action | "pause";
interface PadState {
  buttons: readonly { pressed: boolean }[];
  axes: readonly number[];
}

// Button numbers from the W3C "standard" gamepad mapping.
const PAD_BUTTONS: readonly (readonly [number, PadControl])[] = [
  [14, "left"],
  [15, "right"],
  [13, "duck"],
  [0, "counter"],
  [9, "pause"],
];
const STICK_PRESS = 0.6;
const STICK_RELEASE = 0.35;

/** What a pad is holding down. A stick counts as held until it falls well back. */
export function readPad(pad: PadState, before: ReadonlySet<PadControl>): Set<PadControl> {
  const held = new Set<PadControl>();
  for (const [index, control] of PAD_BUTTONS) if (pad.buttons[index]?.pressed) held.add(control);
  const [x = 0, y = 0] = pad.axes;
  const past = (value: number, control: PadControl) => value > (before.has(control) ? STICK_RELEASE : STICK_PRESS);
  if (past(-x, "left")) held.add("left");
  if (past(x, "right")) held.add("right");
  if (past(y, "duck")) held.add("duck");
  return held;
}

export function createInput(canvas: HTMLCanvasElement, options: Options): Input {
  let touching = false;

  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable]")) return;

    const { code } = event;
    if (code === "KeyR" || code === "KeyM" || code === "KeyP" || code === "Escape") {
      // The press that opens the pause dialog would otherwise go on to close it.
      if (code === "Escape") event.preventDefault();
      if (event.repeat) return;
      if (code === "KeyR") options.onRestart();
      else if (code === "KeyM") options.onMute();
      else options.onPause();
      return;
    }

    const action = keyAction(code);
    if (!action || !options.isLive()) return;
    // Space on a focused control has to press that control.
    if (code === "Space" && target?.closest("button, a, summary")) return;
    event.preventDefault();
    touching = false;
    if (!event.repeat) options.onAction(action);
  });

  document.querySelectorAll<HTMLButtonElement>("[data-action]").forEach((button) => {
    const action = button.dataset.action as Action;
    let handled = false;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      button.classList.add("pressed");
      touching = event.pointerType === "touch";
      handled = true;
      options.onAction(action);
    });
    for (const end of ["pointerup", "pointercancel"]) {
      button.addEventListener(end, () => button.classList.remove("pressed"));
    }
    // Keyboards and screen readers click without a pointer.
    button.addEventListener("click", () => {
      if (!handled) options.onAction(action);
      handled = false;
    });
  });

  // On the canvas itself: swipe to slip or duck, tap to counter. A swipe is
  // judged as soon as it is long enough, not when the finger lifts.
  const drags = new Map<number, { x: number; y: number; at: number }>();
  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") return;
    touching = true;
    drags.set(event.pointerId, { x: event.clientX, y: event.clientY, at: event.timeStamp });
  });
  canvas.addEventListener("pointermove", (event) => {
    const from = drags.get(event.pointerId);
    const action = from && swipeAction(event.clientX - from.x, event.clientY - from.y);
    if (!action) return;
    drags.delete(event.pointerId);
    options.onAction(action);
  });
  canvas.addEventListener("pointerup", (event) => {
    const from = drags.get(event.pointerId);
    drags.delete(event.pointerId);
    if (!from || event.timeStamp - from.at > TAP_MS) return;
    if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < SWIPE_DISTANCE) options.onAction("counter");
  });
  canvas.addEventListener("pointercancel", (event) => drags.delete(event.pointerId));

  const pads = new Map<number, Set<PadControl>>();
  window.addEventListener("gamepadconnected", (event) => pads.set(event.gamepad.index, new Set()));
  window.addEventListener("gamepaddisconnected", (event) => {
    pads.delete(event.gamepad.index);
    if (options.isLive()) options.onPause();
  });

  return {
    poll() {
      if (pads.size === 0) return;
      for (const pad of navigator.getGamepads()) {
        const before = pad && pads.get(pad.index);
        if (!before) continue;
        const held = readPad(pad, before);
        pads.set(pad.index, held);
        for (const control of held) {
          if (before.has(control)) continue;
          touching = false;
          if (control === "pause") options.onPause();
          else if (options.isLive()) options.onAction(control);
          else if (control === "counter") options.onConfirm();
        }
      }
    },
    buzz(pattern) {
      if (touching) navigator.vibrate?.(pattern);
    },
  };
}
