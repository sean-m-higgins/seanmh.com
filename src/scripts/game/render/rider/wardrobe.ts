// The rider's clothes and gear as distance fields around the bind pose. Each
// garment is its own surface so hems, cuffs, and collars overlap the way real
// ones do.

import { Vector3 } from "three";
import { mix } from "../../math";
import { BIND, BODY, type BoneName } from "./rig";
import { ellipsoid, hyp2, hyp3, ring, roundBox, smax, smin, taper, type Box, type Field } from "./sculpt";

export const DYE = {
  /** Safety yellow: opposite the indigo night, and nothing alive is this colour. */
  citron: 0xf6cf12,
  ink: 0x1f2340,
  slate: 0x474f80,
  bone: 0xe6e1d6,
  indigo: 0x5558e8,
  indigoDeep: 0x34349e,
  rubber: 0x0d0f1a,
  steel: 0x9aa3bd,
} as const;

/** Two dyes and the line between them: `edge` is a distance, positive on the second dye's side. */
export interface Paint {
  a: number;
  b: number;
  edge: number;
  roughness: number;
  /** How much the wind moves it, 0..1. */
  loose: number;
  /** Creases: a sharp ridge at every half turn of `fold`, as high as `crease` (0..1) allows. */
  fold: number;
  crease: number;
  /** Signed distances to sewn lines within one colour: panel joins, and where a sleeve is set in. */
  stitch: number;
  armhole: number;
  /** 0..1: how far this cloth rises to lie on a raised thigh. */
  drape: number;
}

export interface Garment {
  field: Field;
  box: Box;
  cell: number;
  paint(x: number, y: number, z: number, out: Paint): void;
  /** Hard gear rides one bone; cloth is weighted between the nearest. */
  bone?: BoneName;
}

/** Stiff gear: two dyes and nothing for the wind to move. */
function dyed(out: Paint, a: number, b: number, roughness: number, edge: number): void {
  out.a = a;
  out.b = b;
  out.roughness = roughness;
  out.edge = edge;
  out.loose = 0;
  out.crease = 0;
  out.stitch = 1;
  out.armhole = 1;
  out.drape = 0;
}

// --- Bone-space coordinates -------------------------------------------------

type Space = (x: number, y: number, z: number) => void;
const p = { x: 0, y: 0, z: 0 };

/** A function that writes a rig-space point into `p` in one bone's space. */
function spaceOf(bone: BoneName): Space {
  const { pos, quat } = BIND[bone];
  const inverse = quat.clone().invert();
  const x = new Vector3(1, 0, 0).applyQuaternion(quat);
  const y = new Vector3(0, 1, 0).applyQuaternion(quat);
  const z = new Vector3(0, 0, 1).applyQuaternion(quat);
  const o = pos.clone().applyQuaternion(inverse);
  return (px, py, pz) => {
    p.x = px * x.x + py * x.y + pz * x.z - o.x;
    p.y = px * y.x + py * y.y + pz * y.z - o.y;
    p.z = px * z.x + py * z.y + pz * z.z - o.z;
  };
}

const inPelvis = spaceOf("pelvis");
const inSpine = spaceOf("spine");
const inChest = spaceOf("chest");
const inHead = spaceOf("head");
const inUpperArm = { L: spaceOf("upperArmL"), R: spaceOf("upperArmR") };
const inForeArm = { L: spaceOf("foreArmL"), R: spaceOf("foreArmR") };
const inHand = { L: spaceOf("handL"), R: spaceOf("handR") };
const inThigh = { L: spaceOf("thighL"), R: spaceOf("thighR") };
const inShin = { L: spaceOf("shinL"), R: spaceOf("shinR") };
const inFoot = { L: spaceOf("footL"), R: spaceOf("footR") };
type Side = "L" | "R";

/** Slow, irregular swell for cloth that is never quite flat. */
const drape = (x: number, y: number, z: number) =>
  Math.sin(19 * x + 7 * y + 2) * Math.sin(17 * y - 9 * z) * Math.sin(15 * z + 11 * x + 1);
/** Creases bunch on the inside of a joint: 1 there (`z` well negative), `least` on the outside. */
const crook = (z: number, least: number) => least + (1 - least) * Math.min(Math.max(0.5 - z / 0.06, 0), 1);
const ramp = (x: number, from: number, to: number) => Math.min(Math.max((x - from) / (to - from), 0), 1);
/** Zero on both lines, and a fair distance near either. */
const eitherLine = (a: number, b: number) => (a * b) / (hyp2(a, b) || 1);
/** Raised patch: 1 within a rounded box's distance `d`, falling off over a stitch's width. */
const patch = (d: number) => Math.min(Math.max(0.5 - d / 0.016, 0), 1);
const bell = (x: number, width: number) => Math.exp(-(x * x) / (width * width));

// --- Jacket ------------------------------------------------------------------

const HEM = -0.125;
const HOOD_Z = -0.105;

function sleeve(side: Side, x: number, y: number, z: number): number {
  inUpperArm[side](x, y, z);
  const { x: ux, y: uy, z: uz } = p;
  const upper = taper(ux, uy, uz, -BODY.upperArm, -0.01, 0.075, 0.088);
  inForeArm[side](x, y, z);
  const { x: fx, y: fy, z: fz } = p;
  // Extra cloth gathers above the cuff
  const gather = 0.013 * bell(fy + 0.19, 0.05);
  let d = smin(upper, taper(fx, fy, fz, -BODY.foreArm - 0.02, 0, 0.05, 0.066) - gather, 0.03);
  // Bunched inside the elbow and at the wrist; the sharp creases are drawn on (see paintSleeve)
  d += 0.006 * Math.sin(fy * 105 + fx * 26) * bell(fy + 0.01, 0.075) * crook(fz, 0.35);
  d += 0.0045 * Math.sin(fy * 150 + fz * 30) * bell(fy + 0.18, 0.05);
  return smax(d, -(fy + BODY.foreArm + 0.012), 0.012);
}

function jacketBody(x: number, y: number, z: number): number {
  inChest(x, y, z);
  const { x: cx, y: cy, z: cz } = p;
  let d = ellipsoid(cx, cy - 0.09, cz + 0.005, 0.182, 0.2, 0.135);
  // Shoulders slope into the sleeves
  const across = Math.max(Math.abs(cx) - 0.12, 0);
  d = smin(d, hyp3(across, cy - 0.165 + 0.12 * Math.abs(cx), cz * 0.95) - 0.082, 0.07);
  inSpine(x, y, z);
  d = smin(d, ellipsoid(p.x, p.y, p.z + 0.004, 0.18, 0.21, 0.143), 0.07);
  inPelvis(x, y, z);
  const { x: hx, y: hy, z: hz } = p;
  d = smin(d, taper(hx * 0.88, hy, hz * 1.02, -0.2, 0.08, 0.2, 0.15), 0.05);
  // Blouses over the hem's drawcord, with pull lines running up from it
  const around = Math.atan2(hz, hx);
  d -= 0.012 * bell(hy + 0.075, 0.05);
  d += 0.005 * Math.sin(around * 9 + hy * 14) * bell(hy + 0.08, 0.08);
  // Rounded swells above the waist read as muscle, so it stays flat there
  d += 0.006 * drape(x, y, z) * ramp(hy, 0.16, 0);
  // Kangaroo pocket
  const pocket = roundBox(hx, hy - 0.09, 0, 0.115, 0.062, 1, 0.02);
  d -= 0.006 * patch(pocket) * (1 - crook(hz, 0));
  return d;
}

/** Hangs open behind the collar, a stiff lip around an empty bag. */
function hood(cx: number, cy: number, cz: number): number {
  const bag = ellipsoid(cx, cy - 0.21, cz - HOOD_Z, 0.13, 0.092, 0.074);
  const mouth = ellipsoid(cx, cy - 0.285, cz - HOOD_Z - 0.022, 0.1, 0.075, 0.062);
  return smax(bag, -mouth, 0.012);
}

function jacket(x: number, y: number, z: number): number {
  const arm = sleeve(x > 0 ? "L" : "R", x, y, z);
  if (Math.abs(x) > 0.32) return arm;
  let d = smin(jacketBody(x, y, z), arm, 0.045);
  inChest(x, y, z);
  const { x: cx, y: cy, z: cz } = p;
  d = smin(d, hood(cx, cy, cz), 0.012);
  // Stand-up collar
  const collar = Math.max(Math.abs(hyp2(cx, cz * 0.95 - 0.004) - 0.086) - 0.012, Math.abs(cy - 0.215) - 0.03);
  d = smin(d, collar, 0.03);
  inPelvis(x, y, z);
  const { x: hx, y: hy, z: hz } = p;
  // Cut higher in front, so it never bunches between the thighs of a deep crouch
  const hem = HEM + 0.055 * (1 - crook(hz - 0.02, 0));
  d = smax(d, hem - hy + 0.006 * Math.sin(4 * Math.atan2(hz, hx)), 0.016);
  // Hollow the hem so it hangs over the trousers
  const inside = Math.max(hyp2(hx * 0.88, hz * 1.02) - 0.158, hy + 0.1);
  return smax(d, -inside, 0.012);
}

/** Down, across each upper arm: toward the gusset. */
const UNDERARM = { L: underarm("upperArmL"), R: underarm("upperArmR") };
function underarm(bone: BoneName): Vector3 {
  const down = new Vector3(0, -1, 0).applyQuaternion(BIND[bone].quat.clone().invert());
  return down.setY(0).normalize();
}

function paintSleeve(side: Side, x: number, y: number, z: number, out: Paint): void {
  inUpperArm[side](x, y, z);
  const { x: ux, y: uy, z: uz } = p;
  const under = UNDERARM[side];
  const gusset = ux * under.x + uz * under.z - 0.03 - 0.5 * Math.max(-uy - 0.06, 0);
  inForeArm[side](x, y, z);
  out.edge = Math.max(gusset, -0.085 - p.y);
  // Distance from the elbow along the sleeve, positive toward the shoulder
  const t = mix(uy + BODY.upperArm, p.y, ramp(p.y, 0.05, -0.03));
  out.fold = t * 21 + 0.75 * Math.sin(Math.atan2(uz, ux));
  out.crease = Math.min(bell(t, 0.08) * crook(p.z, 0.45) + 0.8 * bell(t - 0.16, 0.055) + 0.7 * bell(t + 0.16, 0.05), 1);
  out.loose = 0.5;
}

function paintTorso(x: number, y: number, z: number, out: Paint): void {
  inChest(x, y, z);
  const { x: cx, y: cy, z: cz } = p;
  const lining = 0.006 - hood(cx, cy, cz);
  inPelvis(x, y, z);
  const { x: hx, y: hy, z: hz } = p;
  // Stretch gussets run from under the arms to the hem, where cloth pinches and pulls the most
  const side = Math.min(0.042 + 0.05 * bell(cy - 0.08, 0.08) + 0.02 * ramp(hy, 0.12, -0.05) - Math.abs(cz), 0.15 - cy);
  const zip = cz > 0.03 ? 0.011 - Math.abs(cx) : -1;
  const hem = HEM + 0.055 * (1 - crook(hz - 0.02, 0)) + 0.03 - hy;
  out.edge = smax(smax(side, zip, 0.02), Math.max(lining, hem), 0.02);
  const waist = hy < 0.15;
  const [inward, up] = [0.17 - Math.abs(cx), cy - 0.1];
  if (waist) {
    // Swags where the jacket blouses over its hem
    out.fold = hy * 17 + 0.9 * Math.cos(Math.atan2(hz, hx) * 2 + 0.6) + 5 * cx;
    out.crease = 0.75 * bell(hy - 0.03, 0.075);
  } else {
    // Pull lines radiating from the armpit
    out.fold = Math.atan2(up, inward) * 2.4 + 0.3;
    out.crease = bell(hyp2(inward, up) - 0.075, 0.05) * ramp(inward, -0.02, 0.03);
  }
  out.stitch = eitherLine(cy - 0.115 - 0.12 * Math.abs(cx), 0.15 - Math.abs(cx));
  out.loose = (0.35 + 0.65 * ramp(hy, 0.02, -0.12)) * (hz < 0 ? 1 : 0.7);
}

const onTorso: Paint = { a: 0, b: 0, edge: 0, roughness: 0, loose: 0, fold: 0, crease: 0, stitch: 1, armhole: 1, drape: 0 };

function paintJacket(x: number, y: number, z: number, out: Paint): void {
  const side: Side = x > 0 ? "L" : "R";
  paintSleeve(side, x, y, z, out);
  paintTorso(x, y, z, onTorso);
  // Whichever surface is nearer. Creases fade out at the armhole, since the two patterns do not line up
  const armhole = jacketBody(x, y, z) - sleeve(side, x, y, z);
  const sleeved = ramp(armhole, -0.015, 0.015);
  const near = sleeved > 0.5 ? out : onTorso;
  out.edge = mix(onTorso.edge, out.edge, sleeved);
  out.crease = near.crease * Math.abs(2 * sleeved - 1);
  out.fold = near.fold;
  out.stitch = sleeved > 0.5 ? 1 : onTorso.stitch;
  out.armhole = armhole;
  out.loose = near.loose;
  // The front panel, fading out toward the side seams and the chest
  inPelvis(x, y, z);
  out.drape = ramp(p.z, 0, 0.06) * ramp(p.y, 0.3, 0.16) * (1 - sleeved);
  out.a = DYE.citron;
  out.b = DYE.ink;
  out.roughness = 0.82;
}

// --- Trousers ----------------------------------------------------------------

const CUFF = -BODY.shin - 0.02;
/** Taken in at the hip, under the jacket, or a raised thigh swings that cloth out through its side seam. */
const TUCK = 0.026;

function leg(side: Side, x: number, y: number, z: number): number {
  inThigh[side](x, y, z);
  const { x: tx, y: ty, z: tz } = p;
  const thigh = taper(tx, ty, tz + 0.008, -BODY.thigh, -0.03, 0.092, 0.118) + TUCK * ramp(ty, -0.12, -0.04);
  inShin[side](x, y, z);
  const { x: sx, y: sy, z: sz } = p;
  // Loose below the knee, breaking over the boot
  let d = smin(thigh, taper(sx, sy, sz + 0.012, -BODY.shin - 0.05, 0, 0.1, 0.086), 0.045);
  d -= 0.012 * bell(sy + 0.3, 0.05);
  d += 0.008 * Math.sin(sy * 92 + sx * 24 + Math.sin(sz * 30)) * bell(sy + 0.28, 0.08);
  d += 0.008 * Math.sin(sy * 84 - sx * 20) * bell(sy + 0.02, 0.085) * crook(sz, 0.3);
  // Cargo pocket on the outside of the thigh
  const out = side === "L" ? tx : -tx;
  const pocket = roundBox(0, ty + 0.23, tz + 0.01, 1, 0.072, 0.06, 0.016);
  d -= 0.009 * patch(pocket) * (1 - crook(out, 0));
  return smax(d, CUFF - sy, 0.012);
}

function trousers(x: number, y: number, z: number): number {
  inPelvis(x, y, z);
  // Cut low under the jacket, so the waistband can't work its way through
  let d = smax(ellipsoid(p.x, p.y + 0.02, p.z + 0.008, 0.15, 0.15, 0.127), p.y - 0.01, 0.03);
  d = smin(d, leg("L", x, y, z), 0.05);
  d = smin(d, leg("R", x, y, z), 0.05);
  d += 0.006 * drape(x * 1.3, y, z * 1.2);
  for (const side of ["L", "R"] as const) {
    inShin[side](x, y, z);
    d = smax(d, -Math.max(hyp2(p.x, p.z + 0.012) - 0.072, p.y + BODY.shin - 0.02), 0.01);
  }
  return d;
}

function paintTrousers(x: number, y: number, z: number, out: Paint): void {
  const side: Side = x > 0 ? "L" : "R";
  out.a = DYE.slate;
  out.b = DYE.ink;
  out.roughness = 0.88;
  inShin[side](x, y, z);
  // Reinforced knees and hems
  const knee = p.z > 0 ? 0.085 - hyp2(p.y + 0.02, p.x * 0.9) : -1;
  out.edge = Math.max(knee, -BODY.shin + 0.075 - p.y);
  out.loose = p.y < 0 ? Math.min(0.3 - p.y * 1.6, 1) * (p.z < 0 ? 1 : 0.5) : 0.3;
  const { x: sx, y: sy, z: sz } = p;
  inThigh[side](x, y, z);
  // Distance from the knee along the leg: creases fan behind the knee, stack on the boot, pull at the hip
  const t = mix(p.y + BODY.thigh, sy, ramp(sy, 0.05, -0.03));
  out.fold = t * 22 + 0.7 * Math.sin(Math.atan2(sz, sx));
  out.crease = Math.min(bell(t, 0.09) * crook(sz, 0.15) + 0.9 * bell(t + 0.28, 0.06) + 0.6 * bell(t - 0.3, 0.06), 1);
  out.stitch = side === "L" ? p.x - 0.02 : p.x + 0.02;
  out.armhole = 1;
  out.drape = 0;
}

// --- Boots and bindings --------------------------------------------------------

/** Board top, in foot space. */
const FLOOR = -BODY.ankle;

function bootUpper(x: number, y: number, z: number): number {
  const vamp = Math.max(z, -0.032);
  const t = Math.min(Math.max((vamp + 0.045) / 0.17, 0), 1);
  const foot = hyp3(x, (y - (-0.05 - 0.012 * t)) * 0.95, z - Math.min(vamp, 0.125)) - (0.052 - 0.004 * t);
  const shaft = taper(x, y, z + 0.018 - 0.5 * Math.max(y + 0.02, 0), -0.05, 0.075, 0.054, 0.056);
  return smin(foot, shaft, 0.045);
}

function boot(x: number, y: number, z: number): number {
  const upper = bootUpper(x, y, z) + 0.0022 * Math.sin(z * 170 + y * 120) * bell(x, 0.022) * (z > 0 ? 1 : 0);
  const sole = roundBox(x * (1 - 0.6 * Math.max(z - 0.1, 0)), y - FLOOR - 0.021, z - 0.04, 0.055, 0.014, 0.142, 0.012);
  return smin(upper, sole, 0.012);
}

function binding(x: number, y: number, z: number): number {
  const plate = roundBox(x, y - FLOOR - 0.006, z - 0.025, 0.066, 0.006, 0.125, 0.005);
  // Highback: a curved shell behind the calf, raked forward with it
  const rake = z + 0.03 - 0.32 * (y - FLOOR - 0.03);
  const back = Math.max(Math.abs(hyp2(x, rake) - 0.074) - 0.009, rake + 0.02, Math.max(y - 0.085 + 0.5 * Math.abs(x), FLOOR - y));
  const heelcup = Math.max(Math.abs(hyp2(x, z + 0.028) - 0.076) - 0.009, z - 0.03, Math.abs(y - FLOOR - 0.03) - 0.016);
  const snug = bootUpper(x, y, z) - 0.013;
  const ankleStrap = Math.max(snug, Math.abs(y + 0.018 + 0.75 * (z - 0.03)) - 0.018, -z - 0.01);
  const toeStrap = Math.max(snug, Math.abs(z - 0.098 - 0.25 * (y + 0.04)) - 0.013, FLOOR + 0.02 - y);
  return Math.min(plate, smin(back, heelcup, 0.03), ankleStrap, toeStrap);
}

function footwear(side: Side): Garment[] {
  const foot = inFoot[side];
  const at = BIND[side === "L" ? "footL" : "footR"].pos;
  const shared = {
    bone: side === "L" ? "footL" : "footR",
    cell: 0.0105,
    box: { min: [at.x - 0.13, at.y - 0.13, at.z - 0.16], max: [at.x + 0.13, at.y + 0.17, at.z + 0.24] },
  } as const;
  return [
    {
      ...shared,
      field(x, y, z) {
        foot(x, y, z);
        return boot(p.x, p.y, p.z);
      },
      paint(x, y, z, out) {
        foot(x, y, z);
        dyed(out, DYE.bone, DYE.rubber, 0.6, FLOOR + 0.034 - p.y);
      },
    },
    {
      ...shared,
      cell: 0.0085,
      field(x, y, z) {
        foot(x, y, z);
        return binding(p.x, p.y, p.z);
      },
      paint: (_x, _y, _z, out) => dyed(out, DYE.indigoDeep, DYE.indigoDeep, 0.42, -1),
    },
  ];
}

// --- Mittens -------------------------------------------------------------------

function mitten(side: Side): Garment {
  const hand = inHand[side];
  const palm = side === "L" ? 1 : -1;
  const at = BIND[side === "L" ? "handL" : "handR"].pos;
  return {
    bone: side === "L" ? "handL" : "handR",
    cell: 0.011,
    box: { min: [at.x - 0.15, at.y - 0.17, at.z - 0.15], max: [at.x + 0.15, at.y + 0.1, at.z + 0.15] },
    field(x, y, z) {
      hand(x, y, z);
      const { x: hx, y: hy, z: hz } = p;
      // Fingers curl toward the palm
      const curl = hx * palm - 3 * Math.max(-hy - 0.05, 0) ** 2;
      let d = taper(curl * 1.25, hy, hz * 0.84, -0.1, -0.035, 0.043, 0.042);
      const thumb = taper(curl - 0.008, hy + 0.55 * (hz + 0.03), hz + 0.05 + 0.25 * (hy + 0.03), -0.075, -0.03, 0.019, 0.021);
      d = smin(d, thumb, 0.018);
      const cuff = taper(hx, hy, hz, -0.012, 0.035, 0.041, 0.045) + 0.002 * Math.sin(hy * 260);
      return smin(d, cuff, 0.012);
    },
    paint(x, y, z, out) {
      hand(x, y, z);
      dyed(out, DYE.ink, DYE.indigo, 0.7, p.y + 0.012);
    },
  };
}

// --- Head ------------------------------------------------------------------------

const SKULL_Y = 0.145;
/** The goggle lens sits on this ellipsoid, in head space. */
export const LENS = { y: 0.128, z: 0.012, rx: 0.112, ry: 0.15, rz: 0.132, halfYaw: 1.12, halfHeight: 0.046 } as const;

/** Half height of the goggles at a yaw of `u` (-1..1), and the notch over the nose. */
export const lensHeight = (u: number): number => LENS.halfHeight * (1 - Math.min(Math.abs(u), 1) ** 5) ** 0.42;
export const lensNotch = (u: number): number => 0.02 * bell(u, 0.2);

const onLens = (x: number, y: number, z: number) => ellipsoid(x, y - LENS.y, z - LENS.z, LENS.rx, LENS.ry, LENS.rz);

function helmetShell(x: number, y: number, z: number): number {
  const dome = ellipsoid(x, y - SKULL_Y, z + 0.008, 0.129, 0.135, 0.15);
  // Open face, long over the ears and nape
  const brow = Math.max(y - 0.178, 0.035 - z);
  const ear = 0.045 + 0.02 * Math.max(z / 0.05, 0) - y;
  let d = smax(smax(dome, -brow, 0.016), ear, 0.02);
  // A raised centre ridge and three pairs of vents
  d -= 0.005 * bell(x, 0.032) * (y > SKULL_Y ? 1 : 0);
  const vent = vents(x, y, z);
  return d + 0.006 * Math.min(Math.max(0.5 - vent / 0.02, 0), 1);
}

/** Signed distance to the helmet's six vent slots. */
function vents(x: number, y: number, z: number): number {
  if (y < SKULL_Y + 0.03) return 1;
  const nearest = Math.min(Math.abs(z - 0.052), Math.abs(z + 0.008), Math.abs(z + 0.068));
  return hyp2(Math.abs(x) - 0.058, Math.max(nearest - 0.015, 0)) - 0.009;
}

function face(x: number, y: number, z: number): number {
  const skull = ellipsoid(x, y - 0.12, z - 0.006, 0.098, 0.128, 0.112);
  const nose = ellipsoid(x, y - 0.088, z - 0.114, 0.02, 0.026, 0.02);
  return smin(skull, nose, 0.03) + 0.0025 * Math.sin(y * 170 + Math.abs(x) * 60) * bell(y - 0.03, 0.05);
}

function goggleFrame(x: number, y: number, z: number): number {
  const u = Math.atan2(x, z - LENS.z) / LENS.halfYaw;
  const dy = y - LENS.y;
  const high = lensHeight(u) + 0.011;
  const outline = Math.max(dy - high, -dy - high + lensNotch(u) * 0.9, (Math.abs(u) - 1.05) * 0.12);
  const shell = onLens(x, y, z);
  // Open in front for the lens to sit in
  const opening = Math.max(outline + 0.013, -shell - 0.004);
  return smax(smax(Math.abs(shell) - 0.012, outline, 0.008), -opening, 0.004);
}

const strap = (x: number, y: number, z: number) =>
  smax(ellipsoid(x, y - SKULL_Y, z + 0.008, 0.134, 0.14, 0.155), Math.max(Math.abs(y - LENS.y - 0.006) - 0.02, z - 0.065, -ellipsoid(x, y - SKULL_Y, z + 0.008, 0.118, 0.13, 0.14)), 0.006);

function headgear(cell: number, field: Field, paint: Garment["paint"]): Garment {
  const { x, y, z } = BIND.head.pos;
  return {
    bone: "head",
    cell,
    box: { min: [x - 0.17, y - 0.04, z - 0.21], max: [x + 0.17, y + 0.32, z + 0.21] },
    field(px, py, pz) {
      inHead(px, py, pz);
      return field(p.x, p.y, p.z);
    },
    paint(px, py, pz, out) {
      inHead(px, py, pz);
      paint(p.x, p.y, p.z, out);
    },
  };
}

const HEAD: readonly Garment[] = [
  headgear(0.0115, helmetShell, (x, y, z, out) => {
    const slot = -vents(x, y, z);
    if (slot > -0.02) dyed(out, DYE.bone, DYE.rubber, 0.36, slot);
    else dyed(out, DYE.bone, DYE.indigo, 0.36, y > SKULL_Y ? 0.011 - Math.abs(x) : -1);
  }),
  headgear(0.012, face, (_x, _y, _z, out) => dyed(out, DYE.indigoDeep, DYE.indigoDeep, 0.9, -1)),
  headgear(0.009, goggleFrame, (_x, _y, _z, out) => dyed(out, DYE.ink, DYE.ink, 0.35, -1)),
  headgear(0.0085, strap, (_x, y, _z, out) => dyed(out, DYE.ink, DYE.indigo, 0.8, 0.005 - Math.abs(y - LENS.y - 0.006))),
];

// --- Scarf wrap ---------------------------------------------------------------------

function wrap(x: number, y: number, z: number): number {
  inChest(x, y, z);
  const { x: cx, y: cy, z: cz } = p;
  const around = Math.atan2(cz, cx);
  const lower = ring(cx * 0.96, (cy - 0.252 + 0.22 * cz) * 0.9, cz - 0.006, 0.09, 0.03);
  const upper = ring(cx, cy - 0.285 + 0.1 * cz + 0.12 * cx, cz - 0.008, 0.083, 0.025);
  return smin(lower, upper, 0.012) + 0.004 * Math.sin(around * 5 + cy * 130);
}

export const WARDROBE: readonly Garment[] = [
  {
    field: jacket,
    box: { min: [-0.66, 0.5, -0.36], max: [0.66, 1.4, 0.4] },
    cell: 0.0145,
    paint: paintJacket,
  },
  {
    field: trousers,
    box: { min: [-0.5, 0.05, -0.32], max: [0.5, 0.96, 0.4] },
    cell: 0.0145,
    paint: paintTrousers,
  },
  {
    field: wrap,
    bone: "chest",
    box: { min: [-0.16, 1.1, -0.2], max: [0.16, 1.42, 0.2] },
    cell: 0.011,
    paint: (_x, _y, _z, out) => dyed(out, DYE.indigo, DYE.indigo, 0.92, -1),
  },
  ...footwear("L"),
  ...footwear("R"),
  mitten("L"),
  mitten("R"),
  ...HEAD,
];
