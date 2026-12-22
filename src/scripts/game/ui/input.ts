// Input: keyboard, touch, and gamepad. Two verbs, a direction and an action,
// that mean different things on the surface (steer / pump) and in the air
// (spin / grab), plus the handful of commands that work the screens.

import type { InputState } from "../sim/state";
import { gamepads, setDevice } from "./device";

export type Command = "restart" | "pause" | "mute" | "confirm" | "next" | "prev";

interface Options {
  steerZone: HTMLElement; // full-screen layer: horizontal drag steers
  pumpBtn: HTMLElement | null; // touch-only hold button
  onCommand: (command: Command) => void;
}

const DRAG_FULL = 48; // px of drag for full lock
const DRAG_DEAD = 6; // a resting thumb is never perfectly still, and any drift keeps a spin alive
const STICK_DEAD = 0.2;

const LEFT = new Set(["ArrowLeft", "KeyA"]);
const RIGHT = new Set(["ArrowRight", "KeyD"]);
const ACTION = new Set(["Space", "ArrowUp", "ArrowDown"]);
const COMMANDS: Record<string, Command> = { KeyR: "restart", KeyP: "pause", Escape: "pause", KeyM: "mute" };

/** Standard-mapping gamepad buttons. */
const PAD = { A: 0, RT: 7, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const PAD_COMMANDS: [button: number, command: Command][] = [
  [PAD.START, "pause"],
  [PAD.A, "confirm"],
  [PAD.UP, "prev"],
  [PAD.DOWN, "next"],
];

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/** Removes the dead zone without a step at its edge. */
export function deadzone(value: number, dead: number): number {
  const size = Math.abs(value);
  return size <= dead ? 0 : clamp((Math.sign(value) * (size - dead)) / (1 - dead));
}

/** The returned state is written only when an input changes. */
export function createInput(opts: Options): InputState {
  const state: InputState = { dir: 0, action: false };
  const held = new Set<string>();
  /** Keys pressed or held during a run, and not let go since. */
  const ridden = new Set<string>();
  const touch = { dir: 0, action: false };
  const pad = { dir: 0, action: false };

  function apply(): void {
    const any = (keys: Set<string>) => (held.size && [...keys].some((k) => held.has(k)) ? 1 : 0);
    state.dir = clamp(any(RIGHT) - any(LEFT) + touch.dir + pad.dir);
    state.action = any(ACTION) === 1 || touch.action || pad.action;
  }

  // --- Keyboard ---
  function onKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement) return; // typing initials, not steering
    // Cmd+R, Ctrl+A and friends belong to the browser. macOS also swallows the
    // keyup of anything held with Cmd, so let go of everything now.
    if (e.metaKey || e.ctrlKey || e.altKey) return release();
    const command = COMMANDS[e.code];
    if (command) {
      if (!e.repeat) opts.onCommand(command);
      return;
    }
    if (e.code === "Space" && e.target instanceof HTMLElement && e.target.closest("button, a")) {
      // A press that began on the button works the button; one still held from
      // the run that just ended must not
      if (e.repeat) e.preventDefault();
      return;
    }
    if (!LEFT.has(e.code) && !RIGHT.has(e.code) && !ACTION.has(e.code)) return;
    // Off the snow these keys scroll the page, unless one is still held from the run
    const riding = document.documentElement.dataset.screen === "play";
    if (riding) ridden.add(e.code);
    if (ridden.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    apply();
  }
  function onKeyUp(e: KeyboardEvent): void {
    ridden.delete(e.code);
    if (held.delete(e.code)) apply();
  }

  // --- Touch: one thumb drags to steer from wherever it lands, the other holds the button ---
  let steerId: number | null = null;
  let anchor = 0;
  let pumpId: number | null = null;
  const marker = document.getElementById("steer-marker");
  const knob = document.getElementById("steer-knob");

  function onSteerDown(e: PointerEvent): void {
    if (e.pointerType === "mouse" || steerId !== null) return;
    steerId = e.pointerId;
    anchor = e.clientX;
    opts.steerZone.setPointerCapture(e.pointerId);
    if (marker) {
      marker.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      marker.dataset.on = "";
    }
    if (knob) knob.style.transform = "none";
  }
  function onSteerMove(e: PointerEvent): void {
    if (e.pointerId !== steerId) return;
    // Past full lock the anchor follows the thumb, so turning back answers at once
    anchor = Math.max(e.clientX - DRAG_FULL, Math.min(e.clientX + DRAG_FULL, anchor));
    const drag = e.clientX - anchor;
    if (knob) knob.style.transform = `translateX(${drag}px)`;
    touch.dir = deadzone(drag / DRAG_FULL, DRAG_DEAD / DRAG_FULL);
    apply();
  }
  function onSteerEnd(e: PointerEvent): void {
    if (e.pointerId === steerId) endSteer();
  }
  function endSteer(): void {
    steerId = null;
    touch.dir = 0;
    delete marker?.dataset.on;
    apply();
  }

  function onPumpDown(e: PointerEvent): void {
    e.preventDefault();
    if (pumpId !== null) return;
    pumpId = e.pointerId;
    // Captured, so a thumb that slides off the button is still holding it
    opts.pumpBtn!.setPointerCapture(e.pointerId);
    opts.pumpBtn!.dataset.held = "";
    touch.action = true;
    apply();
  }
  function onPumpEnd(e: PointerEvent): void {
    if (e.pointerId === pumpId) endPump();
  }
  function endPump(): void {
    pumpId = null;
    delete opts.pumpBtn?.dataset.held;
    touch.action = false;
    apply();
  }

  // --- Gamepad: has to be polled, so only while one is connected ---
  let polling = 0;
  const wasDown = new Set<number>();

  function poll(): void {
    const active = gamepads().find((p) => p?.connected);
    if (!active) {
      polling = 0;
      pad.dir = 0;
      pad.action = false;
      wasDown.clear();
      return apply();
    }
    polling = requestAnimationFrame(poll);
    const down = (i: number) => active.buttons[i]?.pressed ?? false;
    const dir = clamp(deadzone(active.axes[0] ?? 0, STICK_DEAD) + (down(PAD.RIGHT) ? 1 : 0) - (down(PAD.LEFT) ? 1 : 0));
    const action = down(PAD.A) || down(PAD.RT);
    if (dir !== pad.dir || action !== pad.action) {
      pad.dir = dir;
      pad.action = action;
      setDevice("gamepad");
      apply();
    }
    for (const [button, command] of PAD_COMMANDS) {
      if (!down(button)) wasDown.delete(button);
      else if (!wasDown.has(button)) {
        wasDown.add(button);
        opts.onCommand(command);
      }
    }
  }
  const startPolling = () => {
    if (!polling) polling = requestAnimationFrame(poll);
  };

  /** The page lost the keyboard or the fingers: no key-up is coming. */
  function release(): void {
    held.clear();
    ridden.clear();
    endSteer();
    endPump();
  }

  addEventListener("keydown", onKeyDown);
  addEventListener("keyup", onKeyUp);
  addEventListener("blur", release);
  addEventListener("gamepadconnected", startPolling);
  opts.steerZone.addEventListener("pointerdown", onSteerDown);
  opts.steerZone.addEventListener("pointermove", onSteerMove);
  opts.steerZone.addEventListener("pointerup", onSteerEnd);
  opts.steerZone.addEventListener("pointercancel", onSteerEnd);
  opts.steerZone.addEventListener("lostpointercapture", onSteerEnd);
  opts.pumpBtn?.addEventListener("pointerdown", onPumpDown);
  opts.pumpBtn?.addEventListener("pointerup", onPumpEnd);
  opts.pumpBtn?.addEventListener("pointercancel", onPumpEnd);
  opts.pumpBtn?.addEventListener("lostpointercapture", onPumpEnd);
  opts.pumpBtn?.addEventListener("contextmenu", (e) => e.preventDefault());
  if (gamepads().some(Boolean)) startPolling(); // connected before the game loaded

  return state;
}
