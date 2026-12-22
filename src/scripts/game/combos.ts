import type { Action } from "./combat.ts";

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

export const combinationFor = (thrown: readonly Action[]): Combination | null =>
  COMBINATIONS.find(({ punches }) => punches.length === thrown.length && punches.every((punch, i) => punch === thrown[i])) ?? null;
