import type { Ink } from "./inks.ts";
import type { HeadName } from "./fighter-heads.ts";
import type { Build, Pose } from "./rig.ts";

export interface Tone { ink: Ink; density: number }
/** Lit, body and shaded densities of the same surface. */
export interface Tones { lit: Tone; body: Tone; shade: Tone }

export type TrunkPattern = "stripe" | "hoops" | "lightning" | "halves" | "null" | "tights" | "champion";
/** The one trick of the print each opponent is named for. */
export type Trick = "misprint" | "echo" | "split" | "hollow" | "robe";

export interface Fighter {
  build: Build;
  /** Multiplies limb widths, then torso widths, then pushes the stomach out. */
  limbs: number;
  torso: number;
  belly: number;
  headSize: number;
  head: HeadName;
  skin: Tones;
  gloves: Tones;
  trunks: Tones;
  trim: Tone;
  boots: Tones;
  pattern: TrunkPattern;
  /** Waistband height up the torso, and hem position down the thigh, from 0 to 1. */
  waistband: number;
  hem: number;
  trick?: Trick;
  /** How this fighter stands when nothing is happening. */
  guard: Partial<Pose>;
  /** Bounces per second, and how high. */
  tempo: number;
  bounce: number;
}

const tone = (ink: Ink, density: number): Tone => ({ ink, density });
const tones = (ink: Ink, lit: number, body: number, shade: number): Tones =>
  ({ lit: tone(ink, lit), body: tone(ink, body), shade: tone(ink, shade) });

const RED = tones("red", 1, 1, 0.55);
const BRIGHT = tones("cream", 1, 1, 0.5);
const DARK = tones("cream", 0.5, 0.1, 0);
const CREAM = tone("cream", 1);
const KEY = tone("key", 1);

const build = (scale: number, change: Partial<Build> = {}): Build => ({
  scale, thigh: 82, shin: 82, spine: 104, neck: 12, upperArm: 66, forearm: 82, shoulders: 41, hips: 14, ...change,
});

/** The one you play: the brightest figure on the sheet, and the only red gloves. */
export const PLAYER: Fighter = {
  build: build(0.95),
  limbs: 1.04, torso: 1.08, belly: 0, headSize: 62, head: "player",
  skin: tones("cream", 1, 1, 0.42),
  gloves: RED, trunks: RED, trim: CREAM, boots: RED,
  pattern: "stripe", waistband: 0.2, hem: 0.62,
  guard: { hipX: -4, hipY: 22, lean: 0.24, bow: 7, nod: 0.02, nearX: 38, nearY: 14, farX: 84, farY: -8 },
  tempo: 1.7, bounce: 4,
};

/** Same order as ROSTER. */
export const OPPONENTS: readonly Fighter[] = [
  // Off-By-One: lanky, one sock up and one down, a second red plate that never lined up.
  {
    build: build(0.96, { thigh: 86, shin: 86, upperArm: 68, shoulders: 37 }),
    limbs: 0.88, torso: 0.9, belly: 0, headSize: 62, head: "offByOne",
    skin: tones("cream", 1, 0.5, 0.2),
    gloves: BRIGHT, trunks: BRIGHT, trim: tone("red", 1), boots: DARK,
    pattern: "hoops", waistband: 0.2, hem: 0.66, trick: "misprint",
    guard: { hipX: -4, hipY: 14, lean: 0.14, bow: 8, nearX: 34, nearY: 26, farX: 82, farY: -14, footF: 46, footR: -52 },
    tempo: 1.5, bounce: 4,
  },
  // Kid Latency: small, quick, low lead hand, and where he was a moment ago.
  {
    build: build(0.88, { thigh: 82, shin: 86, spine: 98, shoulders: 36 }),
    limbs: 0.84, torso: 0.86, belly: 0, headSize: 62, head: "kidLatency",
    skin: tones("cream", 1, 0.38, 0.12),
    gloves: BRIGHT, trunks: tones("cream", 0.5, 0.14, 0), trim: CREAM, boots: BRIGHT,
    pattern: "lightning", waistband: 0.2, hem: 0.5, trick: "echo",
    guard: { hipX: -12, hipY: 26, lean: 0.12, bow: 4, nearX: 36, nearY: 12, farX: 72, farY: 48, footF: 64, footR: -62, heelR: 0.55 },
    tempo: 2.6, bounce: 8,
  },
  // Merge Conflict: square-on, both hands out, printed in two inks that never agreed.
  {
    build: build(0.97, { shoulders: 45 }),
    limbs: 1.08, torso: 1.12, belly: 0, headSize: 62, head: "mergeOurs",
    skin: tones("cream", 1, 0.55, 0.22),
    gloves: BRIGHT, trunks: tones("cream", 0.4, 0.08, 0), trim: CREAM, boots: DARK,
    pattern: "halves", waistband: 0.2, hem: 0.66, trick: "split",
    guard: { hipX: 0, hipY: 28, lean: 0.16, bow: 4, yaw: 1.3, pelvis: 1.3, nearX: 50, nearY: 38, farX: 94, farY: -14, footF: 62, footR: -62 },
    tempo: 1.4, bounce: 4,
  },
  // Null Pointer: an outline with gloves on.
  {
    build: build(0.96),
    limbs: 0.98, torso: 0.98, belly: 0, headSize: 62, head: "nullPointer",
    skin: tones("key", 1, 1, 1),
    gloves: BRIGHT, trunks: tones("key", 1, 1, 1), trim: CREAM, boots: tones("key", 1, 1, 1),
    pattern: "null", waistband: 0.2, hem: 0.62, trick: "hollow",
    guard: { hipX: -2, hipY: 8, lean: 0.12, bow: 16, headX: 6, nod: 0.1, nearX: 20, nearY: 78, farX: 62, farY: 66, footF: 40, footR: -40, heelR: 0.1 },
    tempo: 1.1, bounce: 3,
  },
  // Big Legacy: bare-knuckle stance, strongman tights, enormous.
  {
    build: build(1.05, { shoulders: 48, neck: 7, thigh: 80, shin: 78, spine: 110 }),
    limbs: 1.26, torso: 1.24, belly: 20, headSize: 60, head: "bigLegacy",
    skin: tones("cream", 1, 0.5, 0.2),
    gloves: BRIGHT, trunks: tones("cream", 0.45, 0.12, 0), trim: CREAM, boots: tones("red", 1, 1, 0.5),
    pattern: "tights", waistband: 0.46, hem: 1.5,
    guard: { hipX: -10, hipY: 8, lean: -0.08, bow: -5, nearX: 54, nearY: 42, farX: 98, farY: 14, nearWrist: -0.5, farWrist: -0.4, footF: 40, footR: -44, heelR: 0.05 },
    tempo: 0.9, bounce: 3,
  },
  // Friday Deploy: the champion. Belt, half-shrugged robe, chin up.
  {
    build: build(1, { shoulders: 45, thigh: 84, shin: 84 }),
    limbs: 1.08, torso: 1.12, belly: 0, headSize: 62, head: "fridayDeploy",
    skin: tones("cream", 1, 0.36, 0.1),
    gloves: BRIGHT, trunks: BRIGHT, trim: tone("red", 1), boots: BRIGHT,
    pattern: "champion", waistband: 0.24, hem: 0.72, trick: "robe",
    guard: { hipX: -6, hipY: 20, lean: 0.1, bow: 5, nod: -0.06, nearX: 40, nearY: 20, farX: 88, farY: -2 },
    tempo: 1.3, bounce: 4,
  },
];

/** The other half of Merge Conflict, printed on the far side of the seam. */
export const THEIRS: Partial<Fighter> = {
  head: "mergeTheirs",
  skin: tones("red", 1, 0.85, 0.4),
  gloves: RED, trunks: BRIGHT, trim: KEY, boots: BRIGHT,
};
