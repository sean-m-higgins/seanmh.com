import { cutHead, type HeadStencil } from "./fighter-heads.ts";
import type { Fighter, Tone, Tones } from "./cast.ts";
import type { Inks } from "./inks.ts";
import { clamp, Limb, mix, type Joints, type Pose, type Profile } from "./rig.ts";
import type { Point } from "./world.ts";

/**
 * Draws one posed figure as cut stencils: flat body tone, a crescent of light on
 * the lamp side, a crescent of shade on the other, then a few tapered cuts for
 * muscle. The context must already be in the figure's frame (facing +x, feet at 0).
 */

const ARM: Profile = [
  [0, 17, 18], [0.16, 19.5, 20], [0.36, 17, 18], [0.6, 16.5, 15.5], [0.86, 12, 13], [1, 12, 14],
  [1.14, 14.5, 14], [1.34, 14.5, 13], [1.58, 11, 10.5], [1.75, 9.5, 9.5], [2, 9, 9],
];
const LEG: Profile = [
  [0, 25, 27], [0.25, 28, 28], [0.55, 25, 23], [0.86, 18, 16], [1, 17.5, 14], [1.12, 14.5, 15],
  [1.36, 13, 20.5], [1.6, 10.5, 15.5], [1.85, 9, 10], [2, 9, 9.5],
];
const NECK: Profile = [[0, 12, 15], [1, 14, 17], [2, 17, 22]];
/** Torso half-widths seen side-on and square-on; the yaw blends between them. */
const SIDE: Profile = [
  [0, 13, 17], [0.14, 21, 25], [0.4, 30, 28], [0.75, 27, 25], [1.1, 22, 21], [1.5, 21, 22], [2, 23, 27],
];
const SQUARE: Profile = [
  [0, 16, 18], [0.14, 32, 33], [0.4, 37, 37], [0.75, 32, 32], [1.1, 26, 26], [1.5, 24, 25], [2, 26, 27],
];

/** Toward the ringside lamps: overhead and a little in front of each fighter. */
const LAMP: Point = { x: 0.45, y: -0.89 };
const CUT = 2.6;

interface GloveStencil { fist: Path2D; thumb: Path2D; cuff: Path2D; tape: Path2D; seam: Path2D }
let glove: GloveStencil | null = null;
/** Cut on first use, because Path2D does not exist where the tests run. */
const gloveStencil = () => glove ??= {
  fist: new Path2D("M -21 -14 C -17 -23 0 -29 14 -26 C 28 -23 33 -11 32 3 C 31 17 20 25 5 25 C -8 25 -18 21 -22 14 Z"),
  thumb: new Path2D("M -17 -12 C -13 -26 4 -34 13 -28 C 19 -22 11 -14 2 -11 C -4 -8 -8 -4 -13 -5 Z"),
  cuff: new Path2D("M -43 -13 L -20 -16 L -20 16 L -43 13 Z"),
  tape: new Path2D("M -37 -14 L -31 -15 L -31 15 L -37 14 Z"),
  seam: new Path2D("M 25 -15 C 30 -5 29 8 21 17 C 25 8 26 -5 22 -14 Z"),
};

interface BootStencil { foot: Path2D; sole: Path2D; laces: Path2D }
let boot: BootStencil | null = null;
const bootStencil = () => boot ??= {
  foot: new Path2D("M -12 -14 L 11 -14 C 14 -4 24 0 34 3 C 41 6 42 11 41 15 L -14 15 C -17 8 -15 -4 -12 -14 Z"),
  sole: new Path2D("M -15 11 L 41 11 C 43 14 42 17 40 17 L -14 17 C -16 16 -16 13 -15 11 Z"),
  laces: new Path2D("M 5 -12 L 12 -10 L 12 -7 L 5 -9 Z M 7 -5 L 15 -4 L 16 -1 L 8 -2 Z M 11 1 L 21 2 L 22 5 L 13 4 Z"),
};

const SIZE = 64;
const xs = new Float64Array(SIZE);
const ys = new Float64Array(SIZE);
const p: Point = { x: 0, y: 0 };
const q: Point = { x: 0, y: 0 };

/** Joins `count` scratch points with one soft line, starting a new contour or continuing the last. */
function soften(context: CanvasRenderingContext2D, count: number, start: boolean): void {
  if (start) context.moveTo(xs[0], ys[0]);
  else context.lineTo(xs[0], ys[0]);
  for (let i = 1; i < count - 1; i++) {
    const last = i === count - 2;
    context.quadraticCurveTo(xs[i], ys[i], last ? xs[i + 1] : (xs[i] + xs[i + 1]) / 2, last ? ys[i + 1] : (ys[i] + ys[i + 1]) / 2);
  }
}

/** A patch of a limb between two positions along it, its edges running from one offset across to another. */
function band(context: CanvasRenderingContext2D, limb: Limb, from: number, to: number, front: number, back: number, frontEnd = front, backEnd = back): void {
  const count = Math.max(3, Math.ceil((to - from) * 9) + 1);
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < count; i++) {
      const u = side ? 1 - i / (count - 1) : i / (count - 1);
      limb.at(mix(from, to, u), side ? mix(back, backEnd, u) : mix(front, frontEnd, u), p);
      xs[i] = p.x;
      ys[i] = p.y;
    }
    soften(context, count, side === 0);
  }
  context.closePath();
}

/** Whole limb with a rounded root, so it seats into the body instead of butting against it. */
function outline(context: CanvasRenderingContext2D, limb: Limb, to: number, cap: number): void {
  const length = Math.hypot(limb.joint.x - limb.root.x, limb.joint.y - limb.root.y);
  const over = Math.min(0.9, (cap * limb.width) / Math.max(length, 12));
  const steps = 13;
  let n = 0;
  const put = (along: number, across: number) => {
    limb.at(along, across, p);
    xs[n] = p.x;
    ys[n++] = p.y;
  };
  if (cap) {
    put(-over, 0);
    put(-over, 0.6);
    put(-over * 0.45, 1);
  }
  for (let i = 0; i <= steps; i++) put((i / steps) * to, 1);
  soften(context, n, true);
  n = 0;
  for (let i = steps; i >= 0; i--) put((i / steps) * to, -1);
  if (cap) {
    put(-over * 0.45, -1);
    put(-over, -0.6);
    put(-over, 0);
  }
  soften(context, n, false);
  context.closePath();
}

/** A pointed sliver hugging one edge: how light and shade sit on a round limb. */
function crescent(context: CanvasRenderingContext2D, limb: Limb, from: number, to: number, side: number, depth: number): void {
  const count = 9;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < count; i++) {
      const u = pass ? 1 - i / (count - 1) : i / (count - 1);
      const belly = pass ? depth * Math.sin(Math.PI * u) ** 0.6 : 0;
      limb.at(mix(from, to, u), side * (1 - belly), p);
      xs[i] = p.x;
      ys[i] = p.y;
    }
    soften(context, count, pass === 0);
  }
  context.closePath();
}

/** A knife cut: pointed at both ends, bowed by `bend`, widest in the middle. */
function cut(context: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, bend: number, width: number): void {
  const length = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = (y0 - y1) / length;
  const ny = (x1 - x0) / length;
  const mx = (x0 + x1) / 2 + nx * bend;
  const my = (y0 + y1) / 2 + ny * bend;
  context.moveTo(x0, y0);
  context.quadraticCurveTo(mx + nx * width, my + ny * width, x1, y1);
  context.quadraticCurveTo(mx - nx * width, my - ny * width, x0, y0);
}

/** Kid Latency's trunks: along and across the thigh. */
const BOLT = [[0.0, 0.5], [0.3, 0.05], [0.25, -0.15], [0.48, -0.55], [0.2, 0], [0.25, 0.25]] as const;

export interface Wear {
  /** 0 fresh, 1 about to go down. */
  battered: number;
  /** Sideways swing of trunks hem and robe, from the springs. */
  hem: number;
  robe: number;
}

export class FigureInk {
  private readonly farArm = new Limb(ARM);
  private readonly nearArm = new Limb(ARM);
  private readonly farLeg = new Limb(LEG);
  private readonly nearLeg = new Limb(LEG);
  private readonly arms = [this.farArm, this.nearArm] as const;
  private readonly legs = [this.farLeg, this.nearLeg] as const;
  private readonly neck = new Limb(NECK);
  private readonly trunk = new Limb(SIDE.map(([at]) => [at, 0, 0]));
  private readonly neckMiddle: Point = { x: 0, y: 0 };
  private readonly fighter: Fighter;
  private readonly heads = new Map<string, HeadStencil>();
  private joints!: Joints;
  private pose!: Pose;
  private wear!: Wear;

  constructor(fighter: Fighter) {
    this.fighter = fighter;
  }

  private head(name: Fighter["head"]): HeadStencil {
    let stencil = this.heads.get(name);
    if (!stencil) this.heads.set(name, stencil = cutHead(name));
    return stencil;
  }

  set(joints: Joints, pose: Pose, wear: Wear): void {
    const { build, limbs, torso, belly } = this.fighter;
    const width = build.scale * limbs;
    this.joints = joints;
    this.pose = pose;
    this.wear = wear;
    this.farArm.set(joints.farShoulder, joints.farElbow, joints.farGlove, width);
    this.nearArm.set(joints.nearShoulder, joints.nearElbow, joints.nearGlove, width);
    this.farLeg.set(joints.farHip, joints.farKnee, joints.farAnkle, width);
    this.nearLeg.set(joints.nearHip, joints.nearKnee, joints.nearAnkle, width);
    this.trunk.set(joints.neck, joints.waist, joints.hip, build.scale * torso);
    this.neckMiddle.x = (joints.head.x + joints.neck.x) / 2;
    this.neckMiddle.y = (joints.head.y + joints.neck.y) / 2;
    this.neck.set(joints.head, this.neckMiddle, joints.neck, width);
    const square = Math.abs(Math.sin(joints.yaw));
    const profile = this.trunk.profile as [number, number, number][];
    for (let i = 0; i < profile.length; i++) {
      const row = profile[i];
      row[1] = mix(SIDE[i][1], SQUARE[i][1], square) + belly * Math.max(0, 1 - Math.abs(row[0] - 1.25) * 1.3);
      row[2] = mix(SIDE[i][2], SQUARE[i][2], square);
    }
  }

  /**
   * Every part as one flat silhouette in the context's current styles: the cut
   * around the figure, its rim light, the misprinted plate and the afterimages.
   */
  mask(context: CanvasRenderingContext2D, stroke: number, fill = true): void {
    const finish = (path?: Path2D) => {
      if (path) {
        if (fill) context.fill(path);
        if (stroke) context.stroke(path);
      } else {
        if (fill) context.fill();
        if (stroke) context.stroke();
      }
    };
    context.lineWidth = stroke;
    context.lineJoin = "round";
    if (this.fighter.trick === "robe") {
      context.beginPath();
      this.robeShape(context);
      finish();
    }
    for (const leg of this.legs) {
      context.beginPath();
      outline(context, leg, 2, 6);
      finish();
      context.beginPath();
      this.hemShape(context, leg);
      finish();
    }
    for (const arm of this.arms) {
      context.beginPath();
      outline(context, arm, 1.75, 17);
      finish();
    }
    context.beginPath();
    outline(context, this.trunk, 2, 0);
    finish();
    context.beginPath();
    this.seat(context);
    finish();
    context.beginPath();
    band(context, this.neck, -0.3, 2, 1, -1);
    finish();
    const { nearElbow, nearGlove, farElbow, farGlove, nearAnkle, farAnkle } = this.joints;
    for (const near of [false, true]) {
      this.atGlove(context, near ? nearElbow : farElbow, near ? nearGlove : farGlove, near ? this.pose.nearWrist : this.pose.farWrist, () => {
        finish(gloveStencil().fist);
        finish(gloveStencil().thumb);
        finish(gloveStencil().cuff);
      });
      this.atBoot(context, near ? nearAnkle : farAnkle, near ? this.pose.heelR : this.pose.heelF, () => finish(bootStencil().foot));
    }
    this.atHead(context, () => {
      const head = this.head(this.fighter.head);
      // Stroke width is in world units, and the head has its own scale.
      context.lineWidth = stroke * (100 / this.fighter.headSize);
      finish(head.skull);
      finish(head.dark);
    });
  }

  paint(context: CanvasRenderingContext2D, inks: Inks, look: Fighter): void {
    const hollow = look.trick === "hollow";
    const ink = (tone: Tone) => inks(tone.ink, tone.density);
    context.lineJoin = "round";
    context.lineWidth = hollow ? 2.2 : CUT;
    context.strokeStyle = hollow ? inks("cream") : inks("key");

    if (look.trick === "robe") this.paintRobe(context, inks);
    this.paintLeg(context, inks, look, this.farLeg, false);
    this.paintArm(context, inks, look, this.farArm, false);
    this.paintLeg(context, inks, look, this.nearLeg, true);
    this.paintTorso(context, inks, look);
    this.paintNeck(context, look, ink);
    this.paintTrunks(context, inks, look);
    this.paintHead(context, inks, look);
    this.paintArm(context, inks, look, this.nearArm, true);
  }

  private light(context: CanvasRenderingContext2D, inks: Inks, tones: Tones, limb: Limb, from: number, to: number): void {
    for (const bone of [0, 1] as const) {
      const start = Math.max(from, bone ? 0.94 : from);
      const end = Math.min(to, bone ? to : 1.04);
      if (end - start < 0.1) continue;
      const facing = limb.facing(bone, LAMP.x, LAMP.y);
      const side = facing > 0 ? 1 : -1;
      const strength = Math.min(1, Math.abs(facing) * 2.2);
      context.fillStyle = inks(tones.shade.ink, tones.shade.density);
      context.beginPath();
      crescent(context, limb, start, end, -side, 0.95 * strength);
      context.fill();
      if (tones.lit.density === tones.body.density) continue;
      context.fillStyle = inks(tones.lit.ink, tones.lit.density);
      context.beginPath();
      crescent(context, limb, start, end, side, 0.62 * strength);
      context.fill();
    }
  }

  private paintArm(context: CanvasRenderingContext2D, inks: Inks, look: Fighter, arm: Limb, near: boolean): void {
    const { joints, pose } = this;
    context.fillStyle = inks(look.skin.body.ink, look.skin.body.density);
    context.beginPath();
    outline(context, arm, 1.75, 17);
    context.fill();
    context.stroke();
    if (look.trick !== "hollow") {
      this.light(context, inks, look.skin, arm, -0.1, 1.72);
      context.fillStyle = inks("key");
      context.beginPath();
      const w = arm.width;
      // Where the deltoid tucks under, then the line between biceps and triceps.
      arm.at(0.3, 0.9, p); arm.at(0.5, -0.25, q);
      cut(context, p.x, p.y, q.x, q.y, -4 * w, 1.5 * w);
      arm.at(0.56, -0.2, p); arm.at(0.95, -0.35, q);
      cut(context, p.x, p.y, q.x, q.y, 2 * w, 1.1 * w);
      arm.at(1.06, 0.5, p); arm.at(1.46, -0.05, q);
      cut(context, p.x, p.y, q.x, q.y, 2 * w, 1.2 * w);
      context.fill();
    }
    this.atGlove(context, near ? joints.nearElbow : joints.farElbow, near ? joints.nearGlove : joints.farGlove, near ? pose.nearWrist : pose.farWrist,
      (angle) => this.paintGlove(context, inks, look, angle));
  }

  private paintGlove(context: CanvasRenderingContext2D, inks: Inks, look: Fighter, angle: number): void {
    const { fist, thumb, cuff, tape, seam } = gloveStencil();
    const { lit, shade } = look.gloves;
    // The lamps stay put while the glove turns under them.
    const x = (LAMP.x * Math.cos(angle) + LAMP.y * Math.sin(angle)) * 9;
    const y = (LAMP.y * Math.cos(angle) - LAMP.x * Math.sin(angle)) * 9;
    context.fillStyle = inks(lit.ink, lit.density);
    context.fill(cuff);
    context.stroke(cuff);
    context.fillStyle = inks("key");
    context.fill(tape);
    context.save();
    context.clip(fist);
    context.fillStyle = inks(shade.ink, shade.density);
    context.fill(fist);
    context.translate(x, y);
    context.fillStyle = inks(lit.ink, lit.density);
    context.fill(fist);
    context.restore();
    context.stroke(fist);
    context.fillStyle = inks(lit.ink, lit.density);
    context.fill(thumb);
    context.stroke(thumb);
    context.fillStyle = inks("key");
    context.fill(seam);
  }

  private paintLeg(context: CanvasRenderingContext2D, inks: Inks, look: Fighter, leg: Limb, near: boolean): void {
    const { pose, joints } = this;
    const tights = look.pattern === "tights";
    const skin = tights ? look.trunks : look.skin;
    context.fillStyle = inks(skin.body.ink, skin.body.density);
    context.beginPath();
    outline(context, leg, 2, 6);
    context.fill();
    context.stroke();
    if (look.trick !== "hollow") {
      this.light(context, inks, skin, leg, 0.3, 1.95);
      const w = leg.width;
      context.fillStyle = inks("key");
      context.beginPath();
      leg.at(0.84, 0.7, p); leg.at(1.08, 0.55, q);
      cut(context, p.x, p.y, q.x, q.y, 4 * w, 1.3 * w);
      leg.at(1.12, -0.1, p); leg.at(1.52, -0.42, q);
      cut(context, p.x, p.y, q.x, q.y, -2 * w, 1.3 * w);
      context.fill();
    }

    // Off-By-One has one sock pulled up and one missing.
    if (look.pattern === "hoops" && near) {
      context.fillStyle = inks("cream");
      context.beginPath();
      band(context, leg, 1.2, 1.6, 1.06, -1.06);
      context.fill();
      context.stroke();
      context.fillStyle = inks("red");
      context.beginPath();
      band(context, leg, 1.27, 1.33, 1.02, -1.02);
      band(context, leg, 1.38, 1.44, 1.02, -1.02);
      context.fill();
    }

    const { lit, body, shade } = look.boots;
    context.fillStyle = inks(body.ink, body.density);
    context.beginPath();
    band(context, leg, 1.5, 2.04, 1.14, -1.12, 1.3, -1.25);
    context.fill();
    context.stroke();
    context.fillStyle = inks(shade.ink, shade.density);
    context.beginPath();
    crescent(context, leg, 1.52, 2.04, -1.05, 0.7);
    context.fill();
    this.atBoot(context, near ? joints.nearAnkle : joints.farAnkle, near ? pose.heelR : pose.heelF, () => {
      const stencil = bootStencil();
      context.fillStyle = inks(body.ink, body.density);
      context.fill(stencil.foot);
      context.stroke(stencil.foot);
      const pale = lit.ink === "cream" && body.density > 0.7;
      context.fillStyle = pale ? inks("red") : inks("cream");
      context.fill(stencil.sole);
      context.fillStyle = pale ? inks("key") : inks("cream");
      context.fill(stencil.laces);
    });
    context.fillStyle = lit.ink === "cream" && body.density > 0.7 ? inks("key") : inks("cream");
    context.beginPath();
    for (const at of [1.6, 1.7, 1.8]) band(context, leg, at, at + 0.035, 1.1, 0.25);
    band(context, leg, 1.5, 1.53, 1.12, -1.1);
    context.fill();
  }

  private paintTorso(context: CanvasRenderingContext2D, inks: Inks, look: Fighter): void {
    const { trunk, joints } = this;
    const { lit, body, shade } = look.skin;
    context.fillStyle = inks(body.ink, body.density);
    context.beginPath();
    outline(context, trunk, 2, 0);
    context.fill();
    context.stroke();
    if (look.trick === "hollow") return;

    context.fillStyle = inks(shade.ink, shade.density);
    context.beginPath();
    crescent(context, trunk, 0.12, 1.9, -1, 0.95);
    context.fill();
    if (lit.density !== body.density) {
      context.fillStyle = inks(lit.ink, lit.density);
      context.beginPath();
      crescent(context, trunk, 0.1, 1.5, 1, 0.75);
      context.fill();
    }

    const w = trunk.width;
    const chest = clamp(joints.yaw * 1.6 - 0.3);
    const back = clamp(-joints.yaw * 2);
    const middle = 0.62 * Math.cos(joints.yaw) + 0.08;
    const line = (from: number, fromAcross: number, to: number, toAcross: number, bend: number, width: number) => {
      trunk.at(from, fromAcross, p);
      trunk.at(to, toAcross, q);
      cut(context, p.x, p.y, q.x, q.y, bend * w, width * w);
    };
    context.fillStyle = inks("key");
    context.beginPath();
    if (chest) {
      line(0.52, -0.62, 0.64, middle, -7, 2 * chest);
      line(0.64, middle, 0.5, 0.94, -4, 2 * chest);
      line(0.3, middle, 0.66, middle, 0, 1.2 * chest);
      line(0.74, middle, 1.5, middle * 0.9, 0, 1.3 * chest);
      for (const [at, reach] of [[0.92, 0.46], [1.12, 0.42], [1.32, 0.36]] as const) {
        line(at, middle - reach, at + 0.02, Math.min(0.92, middle + reach), -2, 1.1 * chest);
      }
      for (const at of [0.78, 0.92, 1.06]) line(at, -0.78, at + 0.07, -0.42, 2, 1.3 * chest);
    }
    if (back) {
      line(0.16, 0.1, 1.5, -0.35, -4, 1.6 * back);
      line(0.3, 0.55, 0.66, 0.3, 6, 1.8 * back);
      line(0.34, -0.5, 0.7, -0.25, -6, 1.8 * back);
    }
    context.fill();
  }

  private paintNeck(context: CanvasRenderingContext2D, look: Fighter, ink: (tone: Tone) => string): void {
    context.fillStyle = ink(look.trick === "hollow" ? look.skin.body : look.skin.shade);
    context.beginPath();
    band(context, this.neck, -0.3, 1.9, 1, -1);
    context.fill();
    if (look.trick === "hollow") return;
    // The muscle that runs from behind the ear to the collarbone catches the light.
    context.fillStyle = ink(look.skin.body);
    context.beginPath();
    band(context, this.neck, 0.1, 1.9, 0.1, -0.7, 0.75, -0.5);
    context.fill();
  }

  /** Seat of the trunks: from the waistband down around the hips. */
  private seat(context: CanvasRenderingContext2D): void {
    const { trunk, fighter, joints } = this;
    const top = 2 - fighter.waistband * 2;
    const s = trunk.width;
    trunk.at(top, 1.06, p);
    context.moveTo(p.x, p.y);
    trunk.at((top + 2) / 2, 1.08, q);
    trunk.at(2, 1.12, p);
    context.quadraticCurveTo(q.x, q.y, p.x, p.y);
    const { nearHip, farHip } = joints;
    context.quadraticCurveTo(farHip.x + 26 * s, farHip.y + 20 * s, (nearHip.x + farHip.x) / 2, nearHip.y + 32 * s);
    trunk.at(2, -1.12, p);
    context.quadraticCurveTo(nearHip.x - 33 * s, nearHip.y + 24 * s, p.x, p.y);
    trunk.at((top + 2) / 2, -1.08, q);
    trunk.at(top, -1.06, p);
    context.quadraticCurveTo(q.x, q.y, p.x, p.y);
    context.closePath();
  }

  /** One leg of the trunks. Loose cloth: it flares at the hem and swings late. */
  private hemShape(context: CanvasRenderingContext2D, leg: Limb): void {
    const { fighter, wear } = this;
    if (fighter.pattern === "tights") return;
    const swing = clamp(wear.hem, -0.5, 0.5);
    band(context, leg, 0, fighter.hem, 1, -0.9, 1.38 + swing, -1.34 + swing);
  }

  private paintTrunks(context: CanvasRenderingContext2D, inks: Inks, look: Fighter): void {
    const { trunk, farLeg, nearLeg, wear } = this;
    const { hem, waistband, pattern } = look;
    const { body, shade } = look.trunks;
    const hollow = look.trick === "hollow";
    const swing = clamp(wear.hem, -0.5, 0.5);
    const top = 2 - waistband * 2;
    const trim = inks(look.trim.ink, look.trim.density);
    const w = nearLeg.width;

    const cloth = (leg: Limb, tone: Tone) => {
      context.fillStyle = inks(tone.ink, tone.density);
      context.beginPath();
      this.hemShape(context, leg);
      context.fill();
      context.stroke();
    };
    const trimmed = (leg: Limb, near: boolean) => {
      context.fillStyle = trim;
      context.beginPath();
      if (pattern === "hoops") {
        // Two hoops, and the near leg has one of them a row too high.
        for (const at of near ? [0.16, 0.34] : [0.34, 0.52]) band(context, leg, at, at + 0.09, 1.02 + at * 0.5 + swing * at, -1 - at * 0.45 + swing * at);
      } else if (!hollow) {
        band(context, leg, hem - 0.07, hem, 1.34 + swing, -1.3 + swing);
        if (near && (pattern === "stripe" || pattern === "champion")) band(context, leg, 0.02, hem, -0.18, -0.6, -0.1 + swing, -0.68 + swing);
      }
      context.fill();
    };
    if (pattern !== "tights") {
      cloth(farLeg, hollow ? body : shade);
      trimmed(farLeg, false);
      cloth(nearLeg, body);
    }
    // The seat goes over both legs without an outline, so the cloth reads as one garment.
    context.fillStyle = inks(body.ink, body.density);
    context.beginPath();
    this.seat(context);
    context.fill();
    if (pattern !== "tights" && !hollow) {
      context.save();
      context.beginPath();
      this.hemShape(context, nearLeg);
      context.clip();
      context.fillStyle = inks(shade.ink, shade.density);
      context.beginPath();
      crescent(context, nearLeg, -0.05, hem + 0.2, -1.4 + swing, 0.55);
      context.fill();
      context.restore();
      trimmed(nearLeg, true);
      if (pattern === "lightning") {
        context.beginPath();
        BOLT.forEach(([along, across], i) => {
          nearLeg.at(along, across, p);
          if (i) context.lineTo(p.x, p.y);
          else context.moveTo(p.x, p.y);
        });
        context.fill();
      }
      // Folds falling from the hip, and the crease between the legs.
      context.fillStyle = inks("key");
      context.beginPath();
      for (const [from, to] of [[0.5, 0.95], [0.1, 0.3], [-0.75, -0.95]]) {
        nearLeg.at(hem - 0.34, from, p);
        nearLeg.at(hem - 0.06, to + swing, q);
        cut(context, p.x, p.y, q.x, q.y, 3 * w, 1.3 * w);
      }
      nearLeg.at(0.02, 0.95, p);
      nearLeg.at(hem - 0.06, 1.3 + swing, q);
      cut(context, p.x, p.y, q.x, q.y, -3 * w, 1.6 * w);
      context.fill();
    }

    const deep = pattern === "champion" ? 0.26 : pattern === "tights" ? 0.2 : 0.17;
    context.fillStyle = pattern === "champion" ? inks("key") : trim;
    context.beginPath();
    band(context, trunk, top - 0.03, top + deep, 1.12, -1.12);
    context.fill();
    context.strokeStyle = inks("key");
    context.stroke();
    if (pattern === "tights") {
      // A sash knotted on the near hip.
      trunk.at(top + 0.1, -0.55, p);
      context.fillStyle = inks("cream");
      context.beginPath();
      context.moveTo(p.x - 5, p.y);
      context.quadraticCurveTo(p.x - 16 - wear.hem * 40, p.y + 26, p.x - 10 - wear.hem * 60, p.y + 50);
      context.lineTo(p.x + 4 - wear.hem * 60, p.y + 46);
      context.quadraticCurveTo(p.x + 2, p.y + 20, p.x + 6, p.y);
      context.closePath();
      context.fill();
      context.stroke();
    } else if (pattern === "champion") {
      trunk.at(top + 0.12, 0.42, p);
      context.fillStyle = inks("cream");
      context.beginPath();
      context.ellipse(p.x, p.y, 17 * trunk.width, 15 * trunk.width, this.joints.lean, 0, 7);
      context.fill();
      context.stroke();
      context.fillStyle = inks("red");
      context.beginPath();
      for (let i = 0; i < 10; i++) {
        const angle = (i * Math.PI) / 5 - Math.PI / 2 + this.joints.lean;
        const radius = (i % 2 ? 4 : 10) * trunk.width;
        context.lineTo(p.x + Math.cos(angle) * radius, p.y + Math.sin(angle) * radius);
      }
      context.fill();
      context.fillStyle = inks("cream");
      context.beginPath();
      for (const at of [-0.8, -0.35, 0.02]) band(context, trunk, top + 0.05, top + 0.2, at + 0.12, at - 0.12);
      context.fill();
    } else if (hollow) {
      nearLeg.at(0.3, 0, p);
      context.strokeStyle = inks("cream");
      context.lineWidth = 3.4;
      context.beginPath();
      context.ellipse(p.x, p.y, 9, 11, 0, 0, 7);
      context.moveTo(p.x - 10, p.y + 12);
      context.lineTo(p.x + 10, p.y - 12);
      context.stroke();
      context.lineWidth = 2.2;
    }
    context.strokeStyle = hollow ? inks("cream") : inks("key");
  }

  private paintHead(context: CanvasRenderingContext2D, inks: Inks, look: Fighter): void {
    const head = this.head(look.head);
    const { pose, wear } = this;
    const { lit, body, shade } = look.skin;
    const hollow = look.trick === "hollow";
    const [x, y] = head.eye;
    this.atHead(context, () => {
      context.lineWidth = 4;
      context.fillStyle = inks(body.ink, body.density);
      context.fill(head.skull);
      context.stroke(head.skull);
      context.fillStyle = inks(shade.ink, shade.density);
      context.fill(head.shade);
      context.fillStyle = inks(lit.ink, lit.density);
      context.fill(head.light);
      if (!hollow) {
        context.fill(head.ear);
        context.stroke(head.ear);
      }
      // The skull is outlined whole, then opened again where it runs into the neck.
      context.beginPath();
      context.moveTo(-25, 12);
      context.lineTo(-9, 3);
      context.lineTo(-12, -12);
      context.lineTo(-27, -8);
      context.fillStyle = inks(shade.ink, shade.density);
      context.fill();
      context.fillStyle = inks("key");
      context.fill(head.dark);
      context.fillStyle = inks("cream", 1);
      context.fill(head.marks);

      const feature = hollow ? inks("cream") : inks("key");
      context.fillStyle = feature;
      if (look.head === "bigLegacy") {
        context.stroke(head.marks);
      }
      context.fill(head.brow);
      const shut = Math.max(pose.wince, wear.battered > 0.65 ? 1 : 0) > 0.5;
      context.beginPath();
      if (shut) {
        cut(context, x - 11, y - 5, x + 8, y + 2, 0, 3);
        cut(context, x - 10, y + 8, x + 8, y + 2, 0, 3);
        context.fill();
      } else {
        context.moveTo(x - 12, y + 1);
        context.quadraticCurveTo(x - 2, y - 9, x + 9, y - 4);
        context.lineTo(x + 8, y + 4);
        context.quadraticCurveTo(x - 2, y + 7, x - 12, y + 1);
        context.fill();
        if (!hollow) {
          context.fillStyle = inks("cream");
          context.beginPath();
          context.moveTo(x - 7, y + 1);
          context.quadraticCurveTo(x, y - 5, x + 7, y - 2);
          context.lineTo(x + 6, y + 3);
          context.quadraticCurveTo(x - 1, y + 4, x - 7, y + 1);
          context.fill();
          context.fillStyle = feature;
          context.fillRect(x + 1, y - 5, 5, 9);
        }
      }

      context.fillStyle = feature;
      const open = Math.max(pose.mouth, wear.battered * 0.55);
      context.beginPath();
      if (shut) {
        // Hurt: the corners go down and the teeth stay covered.
        context.moveTo(43, -13);
        context.quadraticCurveTo(33, -30, 18, -9);
        context.quadraticCurveTo(32, -21 + open * 9, 43, -13);
        context.fill();
      } else if (open > 0.25) {
        context.moveTo(42, -23);
        context.quadraticCurveTo(28, -26, 19, -18);
        context.quadraticCurveTo(26, -18 + open * 18, 42, -17 + open * 11);
        context.closePath();
        context.fill();
        context.fillStyle = inks("cream");
        context.fillRect(28, -22, 12, 5);
      } else {
        cut(context, 43, -20, 22, -17, 2, 2.4);
        context.fill();
      }
      if (hollow) return;
      context.fillStyle = inks("key");
      context.beginPath();
      cut(context, 34, -42, 26, -30, -4, 1.6);
      if (wear.battered > 0.45) {
        cut(context, x - 12, y + 13, x + 5, y + 12, -5, 2);
        cut(context, x - 8, y + 19, x + 3, y + 17, -4, 1.6);
      }
      context.fill();
      if (wear.battered > 0.3) {
        // Tape over the brow.
        context.fillStyle = inks("cream");
        context.beginPath();
        context.moveTo(x - 11, y - 21);
        context.lineTo(x + 6, y - 14);
        context.lineTo(x + 3, y - 7);
        context.lineTo(x - 14, y - 14);
        context.closePath();
        context.lineWidth = 3;
        context.fill();
        context.stroke();
      }
    });
    context.lineWidth = hollow ? 2.2 : CUT;
  }

  private robeShape(context: CanvasRenderingContext2D): void {
    const { neck, hip, nearAnkle, lean } = this.joints;
    const s = this.fighter.build.scale;
    const swing = this.wear.robe * s;
    // Hood bunched behind the neck, then the cloth falling clear of the back.
    context.moveTo(neck.x + 20 * s, neck.y - 2 * s);
    context.quadraticCurveTo(neck.x - 8 * s, neck.y - 30 * s, neck.x - 34 * s, neck.y - 20 * s);
    context.quadraticCurveTo(neck.x - 58 * s, neck.y - 4 * s, neck.x - 54 * s, neck.y + 26 * s);
    context.quadraticCurveTo(hip.x - 52 * s + swing * 0.3 - lean * 20, hip.y - 40 * s, hip.x - 72 * s + swing, Math.min(-34 * s, hip.y + 74 * s));
    const bottom = Math.min(-26 * s, hip.y + 84 * s);
    context.quadraticCurveTo(hip.x - 52 * s + swing * 0.8, bottom + 8 * s, hip.x - 34 * s + swing * 0.7, bottom - 6 * s);
    context.quadraticCurveTo((hip.x + nearAnkle.x) / 2 + swing * 0.4, bottom + 6 * s, hip.x + 6 * s + swing * 0.3, bottom - 4 * s);
    context.lineTo(hip.x + 10 * s, hip.y);
    context.closePath();
  }

  private paintRobe(context: CanvasRenderingContext2D, inks: Inks): void {
    const { neck, hip } = this.joints;
    const s = this.fighter.build.scale;
    const swing = this.wear.robe * s;
    context.beginPath();
    this.robeShape(context);
    context.fillStyle = inks("red");
    context.fill();
    context.stroke();
    context.fillStyle = inks("key");
    context.beginPath();
    cut(context, neck.x - 46 * s, neck.y + 34 * s, hip.x - 54 * s + swing * 0.8, hip.y + 66 * s, 8 * s, 3 * s);
    cut(context, neck.x - 36 * s, neck.y + 60 * s, hip.x - 32 * s + swing * 0.6, hip.y + 68 * s, 5 * s, 3.4 * s);
    cut(context, neck.x - 48 * s, neck.y + 10 * s, neck.x - 6 * s, neck.y - 12 * s, 9 * s, 2.4 * s);
    context.fill();
  }

  private atGlove(context: CanvasRenderingContext2D, elbow: Point, at: Point, wrist: number, draw: (angle: number) => void): void {
    const { build, limbs } = this.fighter;
    // Gloves are regulation size: they grow with the arm, but only by half.
    const scale = build.scale * (0.5 + limbs / 2) * 0.8;
    const angle = Math.atan2(at.y - elbow.y, at.x - elbow.x) + wrist;
    context.save();
    context.translate(at.x, at.y);
    context.rotate(angle);
    context.scale(scale, scale);
    draw(angle);
    context.restore();
  }

  private atBoot(context: CanvasRenderingContext2D, ankle: Point, heel: number, draw: () => void): void {
    const { scale } = this.fighter.build;
    context.save();
    context.translate(ankle.x, ankle.y);
    context.rotate(heel);
    context.scale(scale, scale);
    draw();
    context.restore();
  }

  private atHead(context: CanvasRenderingContext2D, draw: () => void): void {
    const { head, headTurn } = this.joints;
    const { squash } = this.pose;
    const size = (this.fighter.headSize / 100) * this.fighter.build.scale;
    context.save();
    context.translate(head.x, head.y);
    context.rotate(headTurn);
    // A landed glove flattens the face toward the back of the skull.
    context.transform(size * (1 - 0.2 * squash), 0, size * 0.12 * squash, size * (1 + 0.08 * squash), -4 * squash * size, 0);
    draw();
    context.restore();
  }
}
