import type { AttackKind, Defense } from "../combat.ts";
import { easeIn, easeInOut, easeOut, easeOver, linear, REST, type Ease, type Key, type Pose } from "./rig.ts";

/**
 * Choreography. A move is a few key poses, each written as what differs from the
 * fighter's own guard, so Big Legacy and Kid Latency throw the same punch in
 * their own posture. Leaving any pose for any move is smoothed by fighters.ts,
 * so a track may start straight on its first strong drawing.
 */
export type Blow = "jab" | "cross" | "hook" | "dig" | "body" | "uppercut" | "overhand";
/** Thrown with the lead hand, which is the far one. */
export const LEAD: ReadonlySet<Blow> = new Set<Blow>(["jab", "hook", "dig"]);
/**
 * The least of the arm's length each blow may land with. The contact drawing is
 * held on screen, so the arms stay long enough to leave both faces clear; only
 * the uppercut is meant to be bent.
 */
export const EXTENSION: Record<Blow, number> = { jab: 0.94, cross: 0.92, hook: 0.8, dig: 0.8, body: 0.86, uppercut: 0.7, overhand: 0.95 };
/** How far the head is already turned in the contact drawing itself, in radians of nod. */
export const JOLT: Record<Blow, number> = { jab: -0.12, cross: -0.15, hook: 0.1, dig: 0, body: 0, uppercut: -0.5, overhand: -0.15 };
type Step = readonly [at: number, change: Partial<Pose>, ease?: Ease];

/** Seconds from the bell of a counter to its contact drawing. */
export const CONTACT = 0.06;
/** Punch tracks run on their own clock: 0 rest, WOUND loaded, 1 landed, 2 fully overcommitted. */
export const WOUND = 0.7;

const LANDED: Record<AttackKind, Partial<Pose>> = {
  "left-straight": {
    hipX: 26, hipY: 40, pelvis: 0.1, lean: 0.42, bow: 0, yaw: -0.7, nod: -0.1, nearAim: 1, nearElbow: 0.55,
    farX: 12, farY: 44, footF: 72, heelR: 0.9, mouth: 0.5,
  },
  "right-straight": {
    hipX: 28, hipY: 46, lean: 0.38, bow: 0, yaw: 1.35, nod: -0.12, farAim: 1, farElbow: 0.5,
    nearX: 26, nearY: 10, footF: 82, heelR: 0.7, mouth: 0.4,
  },
  hook: {
    hipX: 24, hipY: 36, pelvis: 0, lean: 0.32, bow: 2, yaw: -0.8, nod: 0, nearAim: 1, nearElbow: -0.55, nearWrist: 0.35,
    farX: 36, farY: 4, footF: 72, heelR: 1, mouth: 0.6,
  },
};

/** Three wind-ups that never share a silhouette: high and coiled, low and compact, long and wide. */
const PUNCH: Record<AttackKind, readonly Step[]> = {
  "left-straight": [
    [0, {}],
    [0.24, { hipX: -10, hipY: 14, lean: -0.06, yaw: 1.5, nod: 0.1, nearX: -46, nearY: -16, nearElbow: 0.9, farX: 90, farY: -20, heelF: -0.12, footF: 50 }, easeOut],
    [WOUND, { hipX: -14, hipY: 20, lean: -0.12, yaw: 1.62, nod: 0.14, nearX: -56, nearY: -22, nearElbow: 0.9, farX: 96, farY: -24, heelF: -0.25, footF: 52 }, easeInOut],
    [0.86, { hipX: 14, hipY: 30, lean: 0.24, yaw: 0.1, nearX: 78, nearY: -100, nearElbow: 0.7, farX: 60, farY: -8, footF: 70, liftF: 8, heelR: 0.7 }, easeIn],
    [1, LANDED["left-straight"], linear],
    [1.4, { ...LANDED["left-straight"], hipX: 32, hipY: 46, lean: 0.5, yaw: -0.95, nod: 0.05, farX: 0, farY: 60, mouth: 0.8 }, easeOut],
    [2, { ...LANDED["left-straight"], hipX: 30, hipY: 50, lean: 0.54, yaw: -0.95, nod: 0.12, farX: -4, farY: 68, mouth: 0.8 }, easeInOut],
  ],
  "right-straight": [
    [0, {}],
    [0.24, { hipX: 6, hipY: 44, lean: 0.46, bow: 12, yaw: 0.55, nod: -0.12, nearX: 32, nearY: 6, farX: 24, farY: 62, farElbow: 1, heelR: 0.5 }, easeOut],
    [WOUND, { hipX: 0, hipY: 54, lean: 0.52, bow: 16, yaw: 0.4, nod: -0.16, nearX: 30, nearY: 6, farX: 8, farY: 70, farElbow: 1, heelR: 0.55 }, easeInOut],
    [0.86, { hipX: 26, hipY: 44, lean: 0.48, bow: 4, yaw: 1, nearX: 30, nearY: -12, farX: 84, farY: 14, farElbow: 0.8, footF: 82, liftF: 10, heelR: 0.6 }, easeIn],
    [1, LANDED["right-straight"], linear],
    [1.4, { ...LANDED["right-straight"], hipX: 34, hipY: 46, lean: 0.5, yaw: 1.5, nearX: 4, nearY: 50, mouth: 0.8 }, easeOut],
    [2, { ...LANDED["right-straight"], hipX: 30, hipY: 50, lean: 0.54, yaw: 1.5, nearX: -6, nearY: 64, mouth: 0.8 }, easeInOut],
  ],
  hook: [
    [0, {}],
    [0.24, { hipX: 18, hipY: 34, lean: 0.12, yaw: 1.75, nod: -0.05, nearX: -88, nearY: 14, nearElbow: -0.35, nearWrist: -0.3, farX: 40, farY: 14, footF: 62, heelF: -0.1 }, easeOut],
    [WOUND, { hipX: 20, hipY: 44, lean: 0.1, yaw: 1.95, nod: -0.05, nearX: -102, nearY: 6, nearElbow: -0.4, nearWrist: -0.4, farX: 36, farY: 12, footF: 64, heelF: -0.15 }, easeInOut],
    [0.86, { hipX: 24, hipY: 34, lean: 0.2, yaw: 0, nearX: 80, nearY: -100, nearElbow: -0.7, nearWrist: 0.1, farX: 36, farY: 6, footF: 70, heelR: 0.8 }, easeIn],
    [1, LANDED.hook, linear],
    [1.35, { ...LANDED.hook, hipX: 34, hipY: 40, lean: 0.44, yaw: -1.15, nearElbow: -0.4, farX: 30, farY: 48, mouth: 0.8 }, easeOut],
    [2, { ...LANDED.hook, hipX: 34, hipY: 44, lean: 0.48, yaw: -1.4, nearElbow: -0.4, nod: 0.1, farX: 24, farY: 60, mouth: 0.8 }, easeOut],
  ],
};

/** Slipping right hinges forward on long legs, so the arm goes by over the shoulder; left rides back out of range; the duck drops through the floor. */
const DODGE: Record<Defense, Partial<Pose>> = {
  right: {
    hipX: -38, hipY: 30, lean: 1.16, bow: 6, yaw: 0.3, nod: -0.8, nearX: 14, nearY: 44, farX: 44, farY: 40,
    footF: 44, footR: -66, heelR: 0.4,
  },
  left: {
    hipX: -26, hipY: 36, lean: -0.46, bow: -10, yaw: 1.35, nod: 0.4, nearX: 22, nearY: 20, farX: 58, farY: 44,
    footR: -70, heelR: 0, heelF: -0.35,
  },
  duck: {
    hipX: -6, hipY: 104, lean: 0.55, bow: 16, yaw: 0.8, nod: -0.5, nearX: 30, nearY: 6, farX: 54, farY: -8,
    footF: 58, footR: -58, heelR: 0.8,
  },
};

const HOME: Step = [0.44, {}, easeInOut];
const COUNTER: Record<Blow, readonly Step[]> = {
  jab: [
    [0, { hipX: 14, hipY: 26, lean: 0.3, yaw: 0.9, nearX: 26, nearY: -6, farX: 70, farY: 4, footF: 60, heelR: 0.6 }],
    [CONTACT, { hipX: 26, hipY: 24, pelvis: 1, lean: 0.36, bow: 0, yaw: 1.4, nod: -0.06, farAim: 1, farElbow: 0.3, headX: -4, nearX: 22, nearY: -4, footF: 74, heelR: 0.8, mouth: 0.4 }, easeOut],
    [0.13, { hipX: 30, hipY: 24, pelvis: 1.1, lean: 0.38, yaw: 1.5, farX: 138, farY: -14, farElbow: 0.3, nearX: 20, nearY: -4, footF: 76, heelR: 0.85, mouth: 0.4 }, easeOut],
    HOME,
  ],
  dig: [
    [0, { hipX: 16, hipY: 60, lean: 0.5, yaw: 0.4, farX: 66, farY: 58, farElbow: 0.4, nearX: 24, nearY: -8, footF: 64, heelR: 0.6 }],
    [CONTACT, { hipX: 26, hipY: 62, pelvis: 1.4, lean: 0.5, bow: 8, yaw: 1.45, nod: -0.34, farAim: 1, farElbow: 0.8, nearX: 14, nearY: -10, footF: 68, heelF: 0.45, heelR: 0.5, mouth: 0.6 }, easeOut],
    [0.13, { hipX: 32, hipY: 56, pelvis: 1.5, lean: 0.42, yaw: 1.8, nod: -0.3, farX: 96, farY: 30, farElbow: 0.8, nearX: 10, nearY: -8, footF: 68, heelF: 0.55, heelR: 0.5, mouth: 0.6 }, easeOut],
    HOME,
  ],
  cross: [
    [0, { hipX: 10, hipY: 30, lean: 0.34, yaw: 0.3, nearX: 40, nearY: -8, footF: 60, heelR: 0.7 }],
    [CONTACT, { hipX: 36, hipY: 24, pelvis: 0, lean: 0.46, bow: 0, yaw: -0.8, nod: -0.08, nearAim: 1, nearElbow: 0.35, headX: -6, farX: 28, farY: 20, footF: 72, heelR: 0.95, mouth: 0.5 }, easeOut],
    [0.13, { hipX: 44, hipY: 26, pelvis: 0, lean: 0.54, yaw: -1, nearX: 134, nearY: -12, nearElbow: 0.4, farX: 32, farY: 0, footF: 74, heelR: 1.05, mouth: 0.5 }, easeOut],
    HOME,
  ],
  hook: [
    [0, { hipX: 16, hipY: 44, lean: 0.42, yaw: 0.25, farX: 84, farY: 40, farElbow: 0, nearX: 32, footF: 62 }],
    [CONTACT, { hipX: 24, hipY: 44, pelvis: 1.4, lean: 0.36, yaw: 1.5, nod: -0.1, farAim: 1, farElbow: -0.7, farWrist: 0.2, nearX: 14, nearY: 20, footF: 66, heelF: 0.5, heelR: 0.4, mouth: 0.6 }, easeOut],
    [0.14, { hipX: 30, hipY: 36, pelvis: 1.5, lean: 0.24, yaw: 1.95, farX: 104, farY: -26, farElbow: -0.8, farWrist: 0.5, nearX: 6, nearY: 24, footF: 66, heelF: 0.6, mouth: 0.6 }, easeOut],
    HOME,
  ],
  body: [
    [0, { hipX: 10, hipY: 62, lean: 0.6, yaw: 0.4, nearX: 14, nearY: 42, footF: 66, heelR: 0.8 }],
    [CONTACT, { hipX: 34, hipY: 58, pelvis: 0, lean: 0.68, bow: 6, yaw: -0.75, nod: -0.4, nearAim: 1, nearElbow: 0.7, farX: 34, farY: -12, footF: 80, heelR: 1.05, mouth: 0.6 }, easeOut],
    [0.13, { hipX: 42, hipY: 54, pelvis: 0, lean: 0.66, yaw: -0.95, nod: -0.36, nearX: 108, nearY: 34, nearElbow: 0.7, farX: 32, farY: -12, footF: 80, heelR: 1.1, mouth: 0.6 }, easeOut],
    HOME,
  ],
  uppercut: [
    [0, { hipX: 26, hipY: 58, lean: 0.42, yaw: 0.6, nearX: 34, nearY: 72, nearWrist: -0.5, footF: 68, heelR: 0.6 }],
    [CONTACT, { hipX: 40, hipY: 66, pelvis: 0, lean: 0.2, bow: -4, yaw: -0.5, headX: -8, nod: -0.34, nearAim: 1, nearElbow: 1, nearWrist: -0.35, farX: 30, farY: 40, footF: 74, heelR: 1.1, heelF: 0.2, mouth: 0.8 }, easeOut],
    [0.16, { hipX: 56, hipY: -6, pelvis: 0, lean: -0.08, bow: -12, yaw: -0.9, nod: -0.3, nearX: 66, nearY: -108, nearElbow: 0.9, farX: 16, farY: 26, footF: 74, heelR: 1.2, heelF: 0.45, mouth: 0.8 }, easeOut],
    [0.5, {}, easeInOut],
  ],
  overhand: [
    [0, { hipX: 14, hipY: 18, lean: 0.2, yaw: 0.7, nearX: 22, nearY: -96, nearElbow: -0.6, farX: 54, farY: 8, footF: 66, liftF: 8, heelR: 0.8 }],
    [CONTACT, { hipX: 40, hipY: 14, pelvis: -0.2, lean: 0.4, yaw: -0.95, headX: -12, nod: -0.1, nearAim: 1, nearElbow: -0.12, nearWrist: 0.4, farX: 20, farY: 40, footF: 82, heelR: 1.15, mouth: 0.8 }, easeOut],
    [0.16, { hipX: 50, hipY: 44, pelvis: -0.2, lean: 0.86, bow: 8, yaw: -1.25, nod: -0.25, nearX: 104, nearY: 52, nearElbow: -0.4, nearWrist: 0.4, farX: 12, farY: 24, footF: 84, heelR: 1.2, mouth: 0.8 }, easeOut],
    [0.5, {}, easeInOut],
  ],
};

/** Weight forward and hands loaded: where a man stays while he still means to punch. */
const PRESSING: Partial<Pose> = {
  hipX: 26, hipY: 38, lean: 0.4, bow: 6, yaw: 0.6, nod: -0.16, nearX: 26, nearY: 10, farX: 58, farY: 2, footF: 66, heelR: 0.7, mouth: 0.4,
};
/** The same punch in the middle of a combination: out, and back only as far as it takes to throw the next. */
const quick = ([load, contact, through]: readonly Step[]): readonly Step[] =>
  [load, contact, [0.1, through[1], through[2]], [0.21, PRESSING, easeInOut], [0.34, PRESSING], [0.6, {}, easeInOut]];

/** What each blow does to the one it lands on, once the contact drawing lets go. */
const RECOIL: Record<Blow, Partial<Pose>> = {
  jab: {
    hipX: 0, hipY: 16, lean: -0.22, bow: -4, yaw: 1.1, nod: -0.42, nearX: 14, nearY: 36, farX: 60, farY: 32,
    footR: -66, heelF: -0.15, mouth: 1, wince: 1,
  },
  dig: {
    hipX: -22, hipY: 40, pelvis: 0.3, lean: 0.52, bow: 30, yaw: 0.2, nod: 0.4, nearX: 32, nearY: 56, farX: 30, farY: 50,
    footR: -60, footF: 38, heelR: 0.6, mouth: 1, wince: 1,
  },
  cross: {
    hipX: -4, hipY: 18, lean: -0.34, bow: -10, yaw: 1.35, nod: -0.55, nearX: 10, nearY: 34, farX: 66, farY: 26,
    footR: -74, heelF: -0.3, mouth: 1, wince: 1,
  },
  hook: {
    hipX: -20, hipY: 26, pelvis: 0.2, lean: -0.12, bow: 6, yaw: -0.5, headX: -10, nod: 0.5, nearX: 62, nearY: 34, farX: -6, farY: 44,
    footR: -68, heelR: 0.8, mouth: 1, wince: 1,
  },
  body: {
    hipX: -28, hipY: 30, lean: 0.66, bow: 34, yaw: 0.7, nod: 0.25, nearX: 26, nearY: 48, farX: 46, farY: 44,
    footR: -66, footF: 34, heelR: 0.8, mouth: 1, wince: 1,
  },
  uppercut: {
    hipX: 4, hipY: -4, lean: -0.4, bow: -20, yaw: 1.4, nod: -0.8, nearX: -30, nearY: 44, farX: 50, farY: 46,
    footR: -70, heelR: 1, heelF: 0.7, mouth: 1, wince: 1,
  },
  overhand: {
    hipX: -14, hipY: 66, lean: 0.66, bow: 22, yaw: 0.8, headX: 4, nod: 0.6, nearX: 10, nearY: 54, farX: 40, farY: 56,
    footR: -62, heelR: 0.9, mouth: 1, wince: 1,
  },
};

const TAKEN: Record<AttackKind, Partial<Pose>> = {
  "left-straight": { ...RECOIL.cross, hipX: -20, footR: -80 },
  "right-straight": { ...RECOIL.cross, hipX: -28, lean: -0.24, nod: -0.7, yaw: 0.9, footR: -84 },
  hook: { ...RECOIL.hook, hipX: -30, hipY: 44, footR: -78 },
};

/** Hip drop that puts the seat of the trunks on the canvas. */
const SEATED = 138;
const FLOORED: Partial<Pose> = {
  hipX: 68, hipY: SEATED, pelvis: 0.5, lean: -1.5, bow: -3, yaw: 1.1, nod: -0.1, nearX: -28, nearY: 14, nearElbow: -0.5, farX: 72, farY: -22, farElbow: -0.3,
  footF: 162, footR: 120, heelF: -0.5, heelR: 0, wince: 1, mouth: 1,
};
/**
 * Seconds from the final blow to the back hitting the canvas. The fall is played
 * in slow motion (loop.ts), which stretches this to about 1.1 seconds on screen.
 */
export const LANDING = 0.42;
/** Legs go first, then the seat, then the back, which bounces once. */
const FALL: readonly Step[] = [
  [0, RECOIL.uppercut],
  [0.12, { hipX: -8, hipY: 22, lean: 0.08, bow: 12, yaw: 1, nod: 0.45, nearX: 2, nearY: 74, farX: 30, farY: 76, footR: -56, wince: 1, mouth: 1 }, easeInOut],
  [0.2, { hipX: 2, hipY: 44, lean: -0.06, bow: 10, yaw: 1.1, nod: 0.1, nearX: -14, nearY: 72, farX: 30, farY: 78, footR: -50, heelR: 0.6, wince: 1, mouth: 1 }, easeInOut],
  [0.33, { hipX: 44, hipY: SEATED, lean: -0.42, bow: 4, yaw: 1.2, nod: 0.3, nearX: -36, nearY: 20, farX: 50, farY: -26, footF: 128, footR: 80, wince: 1, mouth: 1 }, easeIn],
  [LANDING, { ...FLOORED, lean: -1.52, nearX: -40, nearY: -20, farX: 40, farY: -84, footF: 158, liftF: 92, heelF: -1.2, footR: 138, liftR: 52, heelR: -0.9 }, easeIn],
  [0.54, { ...FLOORED, hipY: SEATED - 9, lean: -1.34, liftF: 48, liftR: 18, heelF: -0.8, farY: -50 }, easeOut],
  [0.7, FLOORED, easeIn],
];

/** Starts once the other man is down: out of the follow-through, and only then the arm. */
const TRIUMPH: readonly Step[] = [
  [0, { hipX: 4, hipY: 26, lean: 0.12, nearX: 26, nearY: -20, farX: 60, farY: 6 }],
  [0.35, { hipX: 0, hipY: 10, lean: -0.1, bow: -8, yaw: 1.2, nod: -0.2, nearX: -34, nearY: -92, nearElbow: 0.5, farX: 42, farY: 44, heelR: 0.9, heelF: 0.3, mouth: 0.7 }, easeOver],
  [1.1, { hipX: 0, hipY: 14, lean: -0.08, bow: -6, yaw: 1.2, nod: -0.12, nearX: -36, nearY: -84, nearElbow: 0.55, farX: 42, farY: 42, heelR: 0.4, mouth: 0.4 }, easeInOut],
  [1.6, {}, easeInOut],
];

const MEET: Partial<Pose> = { hipX: 8, lean: 0.3, farAim: 1, farElbow: 0.4 };
/** Before the first bell: a breath, then lead gloves meet in the middle. */
const TOUCH: readonly Step[] = [
  [0.55, {}],
  [0.85, MEET, easeInOut],
  [1.05, MEET],
  [1.5, {}, easeInOut],
];

const BEATEN: Partial<Pose> = {
  hipX: -16, hipY: 88, pelvis: 0.6, lean: 0.5, bow: 26, yaw: 0.9, nod: 0.55, nearX: 0, nearY: 96, farX: 48, farY: 50, farElbow: 0.4,
  footF: 52, footR: -92, heelR: 1.25, mouth: 0.6, wince: 1,
};
const KNEEL: readonly Step[] = [
  [0, { hipX: -20, hipY: 24, lean: -0.1, yaw: 1, nod: 0.1, nearX: 10, nearY: 60, farX: 44, farY: 60, footR: -70, mouth: 1, wince: 1 }],
  [0.4, { hipX: -14, hipY: 44, lean: 0.26, bow: 16, nod: 0.4, nearX: 4, nearY: 78, farX: 40, farY: 70, footR: -84, heelR: 0.9, mouth: 1, wince: 1 }, easeInOut],
  [0.85, { ...BEATEN, hipY: 94 }, easeIn],
  [1.1, BEATEN, easeOut],
];
const VICTORY: readonly Step[] = [
  [0, {}],
  [0.5, { hipY: 20, nearY: 30, farY: 20 }, easeInOut],
  [0.9, { hipX: 0, hipY: 14, lean: -0.08, bow: -6, yaw: 1.35, nod: -0.16, nearX: -52, nearY: -78, nearElbow: 0.7, farX: 74, farY: -76, farElbow: 0.9, heelR: 0.2, mouth: 0.6 }, easeOver],
];

const WHIFF: readonly Step[] = [
  [0, { hipX: 8, lean: 0.34, yaw: 1.3, farX: 132, farY: -12, farElbow: 0.5, footF: 54, heelR: 0.6 }],
  [0.1, { hipX: 12, lean: 0.38, yaw: 1.35, farX: 134, farY: -8, farElbow: 0.5, footF: 54, heelR: 0.6 }, easeOut],
  [0.32, {}, easeInOut],
];

function cutTrack(guard: Pose, steps: readonly Step[]): Key[] {
  return steps.map(([at, change, ease = easeOut]) => ({ at, pose: { ...guard, ...change }, ease }));
}
function cutTracks<K extends string>(guard: Pose, all: Record<K, readonly Step[]>): Record<K, Key[]> {
  return Object.fromEntries(Object.entries<readonly Step[]>(all).map(([name, steps]) => [name, cutTrack(guard, steps)])) as Record<K, Key[]>;
}
/** Knocked into `pose`, hang there a beat, then find the guard again. */
const knocked = (change: Partial<Pose>, hang: number, home: number): readonly Step[] =>
  [[0, change], [hang, change], [home, {}, easeInOut]];

export function createMoves(stance: Partial<Pose>) {
  const guard: Pose = { ...REST, ...stance };
  const track = (steps: readonly Step[]) => cutTrack(guard, steps);
  const each = <K extends string>(poses: Record<K, Partial<Pose>>, hang: number, home: number) =>
    cutTracks(guard, Object.fromEntries(Object.entries<Partial<Pose>>(poses).map(([name, pose]) => [name, knocked(pose, hang, home)])) as Record<K, readonly Step[]>);
  return {
    guard,
    rest: track([[0, {}]]),
    punch: cutTracks(guard, PUNCH),
    dodge: cutTracks(guard, { left: [[0, DODGE.left]], right: [[0, DODGE.right]], duck: [[0, DODGE.duck]] }),
    counter: cutTracks(guard, COUNTER),
    followUp: cutTracks(guard, Object.fromEntries(Object.entries(COUNTER).map(([blow, steps]) => [blow, quick(steps)])) as Record<Blow, readonly Step[]>),
    recoil: each(RECOIL, 0.13, 0.44),
    taken: each(TAKEN, 0.24, 0.64),
    whiff: track(WHIFF),
    fall: track(FALL),
    triumph: track(TRIUMPH),
    touch: track(TOUCH),
    kneel: track(KNEEL),
    victory: track(VICTORY),
  };
}
export type Moves = ReturnType<typeof createMoves>;
