// What the player is holding. The page words its instructions for it (see
// [data-for] in global.css), and landings are felt through it.

import type { LandingQuality } from "../sim/state";

export type Device = "keyboard" | "touch" | "gamepad";

export function setDevice(device: Device): void {
  const { dataset } = document.documentElement;
  if (dataset.device !== device) dataset.device = device;
}

export function currentDevice(): Device {
  const seen = document.documentElement.dataset.device as Device | undefined;
  return seen ?? (matchMedia("(pointer: fine)").matches ? "keyboard" : "touch");
}

export function watchDevice(): void {
  addEventListener("keydown", () => setDevice("keyboard"));
  addEventListener("pointerdown", (e) => setDevice(e.pointerType === "mouse" ? "keyboard" : "touch"));
  addEventListener("gamepadconnected", () => setDevice("gamepad"));
}

/** Some browsers expose the API but deny access to this page. */
export function gamepads(): (Gamepad | null)[] {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    return [];
  }
}

/** Strength and length of the thump, and the phone's version of it in milliseconds. */
const FEEL: Record<LandingQuality, { strong: number; weak: number; ms: number; buzz: number | number[] }> = {
  clean: { strong: 0.35, weak: 0.6, ms: 90, buzz: 18 },
  sketchy: { strong: 0.6, weak: 0.4, ms: 160, buzz: [20, 40, 20] },
  bail: { strong: 1, weak: 0.8, ms: 380, buzz: 120 },
};

export function thump(quality: LandingQuality): void {
  const { strong, weak, ms, buzz } = FEEL[quality];
  const device = currentDevice();
  if (device === "touch") navigator.vibrate?.(buzz);
  if (device !== "gamepad") return;
  for (const pad of gamepads()) {
    pad?.vibrationActuator
      ?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak })
      .catch(() => {}); // not every pad has motors
  }
}
