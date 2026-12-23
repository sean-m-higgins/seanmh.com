import type { Action } from "./combat.ts";

export const PUNCH = { counter: "jab", left: "hook", duck: "body", right: "overhand" } as const;

export interface Combination {
  name: string;
  /** What follows the counter, in order. No list is the start of another, so each ends the moment it is complete. */
  punches: readonly Action[];
}

export const COMBINATIONS: readonly Combination[] = [
  { name: "Hotfix", punches: ["left", "right", "counter"] },
  { name: "Rollback", punches: ["right", "left", "duck"] },
  { name: "Force Push", punches: ["duck", "duck", "counter"] },
  { name: "Full Stack", punches: ["duck", "left", "right", "counter"] },
  { name: "Code Freeze", punches: ["counter", "counter", "duck", "left"] },
  { name: "Ship It", punches: ["counter", "right", "left", "right"] },
];

/** No named finish is a prefix of another, so a complete match is unambiguous. */
export const matchingCombo = (thrown: readonly Action[]): Combination | undefined =>
  COMBINATIONS.find(({ punches }) => thrown.every((punch, i) => punch === punches[i]));
