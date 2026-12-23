import type { Defense } from "./combat.ts";

export interface Opponent {
  name: string;
  /** One line for the entrance card. */
  line: string;
  /** Given the previous cue, which defense is most likely to come next? */
  after: Partial<Record<Defense, Defense>>;
}

/** The card, in order. Past the last name it starts again from the top. */
export const ROSTER: readonly Opponent[] = [
  { name: "Off-By-One", line: "watch for left, duck, right", after: { left: "duck", duck: "right", right: "left" } },
  { name: "Kid Latency", line: "after either slip, expect a hook", after: { left: "duck", right: "duck" } },
  { name: "Merge Conflict", line: "likes to make you slip side to side", after: { left: "right", right: "left" } },
  { name: "Null Pointer", line: "watch for left, duck, left", after: { left: "duck", duck: "left" } },
  { name: "Big Legacy", line: "watch for right, duck, right", after: { right: "duck", duck: "right" } },
  { name: "Friday Deploy", line: "watch for right, duck, left", after: { right: "duck", duck: "left", left: "right" } },
];

export const opponentAt = (index: number): Opponent => ROSTER[index % ROSTER.length];
