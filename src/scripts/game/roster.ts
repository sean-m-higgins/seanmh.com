export interface Opponent {
  name: string;
  /** One line for the entrance card. */
  line: string;
}

/** The card, in order. Past the last name it starts again from the top. */
export const ROSTER: readonly Opponent[] = [
  { name: "Off-By-One", line: "always one step out of place" },
  { name: "Kid Latency", line: "you feel it before you see it" },
  { name: "Merge Conflict", line: "comes at you from both sides" },
  { name: "Null Pointer", line: "nobody there until it lands" },
  { name: "Big Legacy", line: "undefeated since 1998" },
  { name: "Friday Deploy", line: "the champion. nobody fights on a Friday" },
];

export const opponentAt = (index: number): Opponent => ROSTER[index % ROSTER.length];
