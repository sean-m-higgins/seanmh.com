import { PUNCH } from "../combos.ts";
import { bellRung, type Action, type AttackKind, type CombatEvent, type Defense, type GameState } from "../combat.ts";
import { T } from "../tuning.ts";
import { OPPONENTS, PLAYER, THEIRS, type Fighter } from "./cast.ts";
import { FigureInk } from "./fighter-ink.ts";
import { CONTACT, createMoves, EXTENSION, JOLT, LANDING, LEAD, WOUND, type Blow, type Moves } from "./fighter-moves.ts";
import type { Inks } from "./inks.ts";
import {
  blendPose, clamp, createJoints, easeInOut, mix, POSE_KEYS, REST, samplePose, settleFactor, solve, stepSpring,
  type Joints, type Key, type Pose, type Spring,
} from "./rig.ts";
import { WORLD, type Actor, type Point } from "./world.ts";

export interface Fighters extends Actor {
  /** World position of the last blow landed, for sparks and sweat. */
  contact(): Point;
}

/** The punch itself, after the wind-up. Short enough to look thrown at any telegraph speed. */
const STRIKE_SECONDS = 0.15;
/** The same punch when the player has already gone. */
const HURRIED_SECONDS = 0.09;
/** How long a glove leaves ink behind it. */
const SMEAR_SECONDS = 0.075;
/** World units: short enough to stay beside the glove and not sprout from behind the body. */
const SMEAR_LENGTH = 80;
/** World units per second below which a glove is not travelling, only moving. */
const SMEAR_SPEED = 900;
const SMEAR_POINTS = 14;
/** Middle of a glove to its knuckles. */
const KNUCKLES = 25;
/** Knockdown timeline, in seconds since the last blow: the arm goes up, the loser goes, the next one walks in. */
const RAISE = LANDING + 0.3;
/** The floored man is hauled out by the shoulders, faster and faster, past the edge of the widest screen. */
const HAUL = { from: 1.3, to: 1.7, distance: 1000 };
const WALK = { from: 1.72, to: 2.5, distance: 250 };
const STEP = 62;
const ECHO_SECONDS = 0.05;
const ECHOES = 3;

type Hand = "near" | "far";
interface Trail { x: Float64Array; y: Float64Array; age: Float64Array; next: number }
const createTrail = (): Trail =>
  ({ x: new Float64Array(SMEAR_POINTS), y: new Float64Array(SMEAR_POINTS), age: new Float64Array(SMEAR_POINTS).fill(1), next: 0 });

const copyJoints = (from: Joints, to: Joints) => {
  for (const key of Object.keys(from) as (keyof Joints)[]) {
    const value = from[key];
    if (typeof value === "number") (to[key] as number) = value;
    else Object.assign(to[key], value);
  }
};

/** One fighter: a guard, whatever move is playing over it, and the loose cloth. */
class Figure {
  readonly fighter: Fighter;
  readonly moves: Moves;
  readonly joints = createJoints();
  /** Where an aimed glove goes, in this figure's frame. */
  readonly target: Point = { x: 0, y: 0 };
  /** Extra tiredness over the guard, from 0 to 1. */
  tired = 0;
  battered = 0;
  /** From 0 to 1: how far the floored man has been hauled out of the ring. */
  hauled = 0;
  /** 1 at the instant a glove lands on this face, then gone. */
  impact = 0;
  /** Which way that glove turns the head while it is on it. */
  jolt = 0;
  /** The least of the arm's length an aimed punch may land with. */
  extension = 0.8;
  track: readonly Key[];
  time = 0;
  /** True while the track is being scrubbed by the state instead of played. */
  driven = false;
  /** The hand with a punch on its way, the only one that leaves a smear. */
  striking: Hand | null = null;
  private readonly station: number;
  private readonly facing: 1 | -1;
  private readonly still: boolean;
  private readonly ink: FigureInk;
  private readonly theirs: FigureInk | null = null;
  private readonly look: Fighter;
  private readonly pose: Pose = { ...REST };
  private readonly offset: Pose = { ...REST };
  private offsetAge = 9;
  private settle = 0.1;
  private clock = 0;
  private beat = 0;
  private readonly hem: Spring = { value: 0, velocity: 0 };
  private readonly robe: Spring = { value: 0, velocity: 0 };
  private readonly wear = { battered: 0, hem: 0, robe: 0 };
  private lastHip = 0;
  private lastFootF = 0;
  private lastFootR = 0;
  private readonly trails: Record<Hand, Trail> = { near: createTrail(), far: createTrail() };
  private readonly echoes: Joints[] = [];
  private echoAge = 0;

  constructor(fighter: Fighter, station: number, facing: 1 | -1, still: boolean) {
    this.fighter = fighter;
    this.station = station;
    this.facing = facing;
    this.still = still;
    this.moves = createMoves(fighter.guard);
    this.track = this.moves.rest;
    this.ink = new FigureInk(fighter);
    this.look = { ...fighter, ...THEIRS };
    if (fighter.trick === "split") this.theirs = new FigureInk(this.look);
    if (fighter.trick === "echo" && !still) for (let i = 0; i < ECHOES; i++) this.echoes.push(createJoints());
    blendPose(this.pose, this.moves.guard, this.moves.guard, 0);
    solve(this.joints, this.pose, fighter.build, this.target);
    for (const echo of this.echoes) copyJoints(this.joints, echo);
    this.lastHip = this.joints.hip.x;
    this.lastFootF = this.pose.footF;
    this.lastFootR = this.pose.footR;
  }

  /** Starts a move. The jump from the current drawing to its first one melts away over `settle`. */
  play(track: readonly Key[], settle: number, driven = false): void {
    for (const key of POSE_KEYS) this.offset[key] = this.pose[key] - track[0].pose[key];
    this.offsetAge = 0;
    this.settle = settle;
    this.track = track;
    this.time = 0;
    this.driven = driven;
  }

  /** Lets both arms go at once: a missed punch is knocked away, not carried into the next drawing. */
  dropArms(): void {
    for (const key of POSE_KEYS) if (/^(near|far)/.test(key)) this.offset[key] = 0;
  }

  toWorld(point: Point, out: Point): Point {
    out.x = this.station + point.x * this.facing;
    out.y = WORLD.floor + point.y;
    return out;
  }

  aimAt(world: Point): void {
    this.target.x = (world.x - this.station) * this.facing;
    this.target.y = world.y - WORLD.floor;
  }

  /** Somewhere a glove can land, in world space. */
  spot(where: "face" | "chin" | "temple" | "ribs", out: Point): Point {
    const { head, headTurn, waist } = this.joints;
    const size = (this.fighter.headSize / 100) * this.fighter.build.scale;
    if (where === "ribs") {
      out.x = waist.x + 24 * this.fighter.build.scale * this.fighter.torso;
      out.y = waist.y - 12;
      return this.toWorld(out, out);
    }
    const [x, y] = where === "face" ? [42, -36] : where === "chin" ? [32, 8] : [14, -94];
    out.x = head.x + (Math.cos(headTurn) * x - Math.sin(headTurn) * y) * size;
    out.y = head.y + (Math.sin(headTurn) * x + Math.cos(headTurn) * y) * size;
    return this.toWorld(out, out);
  }

  advance(dt: number, heat: number, loose: number): void {
    const { pose, still } = this;
    if (!this.driven) this.time += dt;
    this.offsetAge += dt;
    this.clock += dt;
    this.beat += dt * this.fighter.tempo * (1 + heat * 0.5) * (1 - this.tired * 0.35);
    this.impact = Math.max(0, this.impact - dt / 0.12);
    samplePose(pose, this.track, this.time, still && !this.driven);

    const left = settleFactor(this.offsetAge, still ? Math.min(0.12, this.settle) : this.settle);
    if (left > 0) for (const key of POSE_KEYS) pose[key] += this.offset[key] * left;

    // Tired arms are the first thing to drop.
    pose.hipY += 7 * this.tired * loose;
    pose.nearY += 16 * this.tired * loose;
    pose.farY += 20 * this.tired * loose;
    pose.bow += 7 * this.tired * loose;
    pose.nod += 0.12 * this.tired * loose;
    pose.mouth = Math.max(pose.mouth, this.tired > 0.45 ? 0.45 : 0);
    if (!still) {
      const step = this.beat * Math.PI * 2;
      const hop = Math.max(0, Math.sin(step)) * this.fighter.bounce * loose * (1 - this.tired * 0.8);
      pose.hipY -= hop;
      pose.heelR += hop * 0.03;
      pose.heelF += hop * 0.03;
      pose.hipX += Math.sin(step / 2) * 2.4 * loose;
      const breath = Math.sin(this.clock * (2.6 + this.tired * 4)) * (0.6 + this.tired);
      pose.bow += breath * 1.6;
      pose.nearY += breath * 1.4 + Math.sin(step / 2 + 1) * 2 * loose;
      pose.farY += breath * 1.6 + Math.sin(step / 2 + 2.2) * 3 * loose;
      pose.farX += Math.sin(step / 2) * 4 * loose;
    }
    pose.squash = this.impact;
    pose.nod += this.jolt * this.impact;
    solve(this.joints, pose, this.fighter.build, this.target);
    this.driveHips();
    if (dt > 0) {
      // A foot that is changing place has to leave the floor to do it.
      pose.liftF += Math.min(15, Math.abs(pose.footF - this.lastFootF) / dt * 0.05);
      pose.liftR += Math.min(12, Math.abs(pose.footR - this.lastFootR) / dt * 0.05);
      this.lastFootF = pose.footF;
      this.lastFootR = pose.footR;
    }
    solve(this.joints, pose, this.fighter.build, this.target);

    if (dt > 0 && !still) {
      const speed = (this.joints.hip.x - this.lastHip) / dt;
      this.lastHip = this.joints.hip.x;
      stepSpring(this.hem, clamp(-speed / 700, -0.45, 0.45), dt);
      stepSpring(this.robe, clamp(-speed / 5, -70, 60), dt, 90, 9);
      this.leaveTrail("near", this.joints.nearGlove, dt);
      this.leaveTrail("far", this.joints.farGlove, dt);
      this.echoAge += dt;
      if (this.echoes.length && this.echoAge >= ECHO_SECONDS) {
        this.echoAge = 0;
        this.echoes.unshift(this.echoes.pop()!);
        copyJoints(this.joints, this.echoes[0]);
      }
    }
    this.wear.battered = this.battered;
    this.wear.hem = this.hem.value;
    this.wear.robe = this.robe.value;
  }

  /** The legs finish an aimed punch: the hips go in after one that would fall short, and sit back from one that is smothered. */
  private driveHips(): void {
    const { pose, joints, target } = this;
    const { build } = this.fighter;
    const aim = Math.max(pose.nearAim, pose.farAim);
    if (aim < 0.02) return;
    const shoulder = pose.nearAim > pose.farAim ? joints.nearShoulder : joints.farShoulder;
    const arm = (build.upperArm + build.forearm) * build.scale;
    const rise = target.y - shoulder.y;
    const away = target.x - shoulder.x;
    const across = (reach: number) => Math.sqrt(Math.max(0, reach * reach - rise * rise));
    const shift = (away - clamp(away, across(arm * this.extension), across(arm * 0.97))) * aim / build.scale;
    pose.hipX += shift;
    pose.footF += shift * 0.8;
    // Going in, the rear foot is brought half way up; giving ground takes both.
    pose.footR += shift * (shift < 0 ? 1 : 0.5);
  }

  private leaveTrail(hand: Hand, at: Point, dt: number): void {
    const trail = this.trails[hand];
    for (let i = 0; i < SMEAR_POINTS; i++) trail.age[i] += dt;
    trail.x[trail.next] = at.x;
    trail.y[trail.next] = at.y;
    trail.age[trail.next] = 0;
    trail.next = (trail.next + 1) % SMEAR_POINTS;
  }

  /** The path a fast glove has just taken, pointed at the old end. */
  private drawSmear(context: CanvasRenderingContext2D, inks: Inks, hand: Hand): void {
    const trail = this.trails[hand];
    let length = 0;
    let count = 0;
    let at = (trail.next + SMEAR_POINTS - 1) % SMEAR_POINTS;
    while (count < SMEAR_POINTS - 1) {
      const before = (at + SMEAR_POINTS - 1) % SMEAR_POINTS;
      if (trail.age[before] > SMEAR_SECONDS || length > SMEAR_LENGTH) break;
      length += Math.hypot(trail.x[before] - trail.x[at], trail.y[before] - trail.y[at]);
      at = before;
      count++;
    }
    if (length < 45 || length < SMEAR_SPEED * trail.age[at]) return;
    const { scale } = this.fighter.build;
    const tone = this.fighter.gloves.lit;
    for (const [spread, density] of [[20, 0.5], [6, 1]] as const) {
      context.fillStyle = inks(tone.ink, density);
      context.beginPath();
      let lastX = 0;
      let lastY = 0;
      for (const side of [1, -1]) {
        for (let step = 0; step <= count; step++) {
          const i = side > 0 ? step : count - step;
          const index = (at + i) % SMEAR_POINTS;
          const from = (at + Math.max(0, i - 1)) % SMEAR_POINTS;
          const to = (at + Math.min(count, i + 1)) % SMEAR_POINTS;
          const dx = trail.x[to] - trail.x[from];
          const dy = trail.y[to] - trail.y[from];
          const size = Math.hypot(dx, dy) || 1;
          const width = side * spread * scale * (i / count);
          const x = trail.x[index] - (dy / size) * width;
          const y = trail.y[index] + (dx / size) * width;
          if (step === 0) context.lineTo(x, y);
          else context.quadraticCurveTo(lastX, lastY, (lastX + x) / 2, (lastY + y) / 2);
          lastX = x;
          lastY = y;
        }
        context.lineTo(lastX, lastY);
      }
      context.closePath();
      context.fill();
    }
  }

  private enter(context: CanvasRenderingContext2D): void {
    context.translate(this.station, WORLD.floor);
    context.scale(this.facing, 1);
  }

  draw(context: CanvasRenderingContext2D, inks: Inks): void {
    if (this.hauled >= 1) return;
    const { ink, joints, pose, wear, fighter } = this;
    const { trick } = fighter;
    context.save();
    context.translate(this.hauled ** 2 * HAUL.distance, 0);
    this.enter(context);

    const middle = (joints.nearAnkle.x + joints.farAnkle.x + joints.hip.x * 2) / 4;
    const spread = Math.abs(joints.farAnkle.x - joints.nearAnkle.x) / 2 + 34 + Math.abs(joints.neck.x - joints.hip.x) * 0.4;
    context.fillStyle = inks("key");
    context.beginPath();
    context.ellipse(middle, 4, spread, 11, 0, 0, 7);
    context.fill();

    this.echoes.forEach((echo, index) => {
      // Too close to see, or left behind by someone who has only just walked in.
      const apart = Math.abs(echo.head.x - joints.head.x) + Math.abs(echo.nearGlove.x - joints.nearGlove.x);
      if (apart < 14 || apart > 350) return;
      ink.set(echo, pose, wear);
      context.fillStyle = inks("red", [0.75, 0.5, 0.28][index]);
      ink.mask(context, 0);
    });
    ink.set(joints, pose, wear);

    // The figure is knocked out of whatever is behind it, then lit along the back edge.
    context.strokeStyle = inks("key");
    ink.mask(context, 13, false);
    if (trick === "misprint") {
      context.save();
      context.translate(-9, 5);
      context.fillStyle = inks("red");
      ink.mask(context, 0);
      context.restore();
    }
    if (trick === "hollow") {
      context.strokeStyle = inks("cream");
      ink.mask(context, 9, false);
    } else if (fighter !== PLAYER) {
      context.save();
      context.translate(-3.4, -2.2);
      context.fillStyle = inks("cream");
      ink.mask(context, 0);
      context.restore();
    }
    if (this.striking && !this.still) this.drawSmear(context, inks, this.striking);
    ink.paint(context, inks, fighter);
    if (this.theirs) this.drawTheirs(context, inks, this.theirs);
    context.restore();
  }

  /** Reprints the front half of the figure in the other ink, along a torn seam. */
  private drawTheirs(context: CanvasRenderingContext2D, inks: Inks, theirs: FigureInk): void {
    const { head, neck, waist, hip, lean } = this.joints;
    context.save();
    context.beginPath();
    const crown = { x: head.x + Math.sin(lean) * 110 + 2, y: head.y - Math.cos(lean) * 110 };
    // Below the belt the seam drops straight between the feet, until the figure is on its back.
    const fall = Math.min(lean * 0.3, lean);
    const foot = { x: hip.x + 4 - Math.sin(fall) * 220, y: hip.y + Math.cos(fall) * 220 };
    const spine = [crown, head, neck, waist, hip, foot];
    let tooth = 1;
    context.moveTo(crown.x, crown.y);
    for (let i = 1; i < spine.length; i++) {
      for (let step = 1; step <= 4; step++) {
        tooth = -tooth;
        context.lineTo(mix(spine[i - 1].x, spine[i].x, step / 4) + tooth * 5 + 4, mix(spine[i - 1].y, spine[i].y, step / 4));
      }
    }
    const frontX = Math.cos(lean) * 500;
    const frontY = Math.sin(lean) * 500;
    context.lineTo(foot.x + frontX, foot.y + frontY);
    context.lineTo(crown.x + frontX, crown.y + frontY);
    context.closePath();
    context.clip();
    theirs.set(this.joints, this.pose, this.wear);
    theirs.paint(context, inks, this.look);
    context.restore();
  }
}

/** Counters that suit the weight each defense leaves you with: the favourite, then the one that keeps it from repeating. */
const ANSWERS: Record<Defense, { clean: readonly Blow[]; perfect: readonly Blow[] }> = {
  right: { clean: ["hook", "body"], perfect: ["uppercut", "overhand"] },
  left: { clean: ["cross", "hook"], perfect: ["overhand", "uppercut"] },
  duck: { clean: ["body", "cross"], perfect: ["uppercut", "overhand"] },
};

// A replay starts mid-bout, without the preceding blow that broke a tie.
// Keep the chosen counter for exactly as long as its combat event survives.
const counters = new WeakMap<CombatEvent, Blow>();

/** Where a punch goes when it finds nobody: short of the head, or over it, with air between. */
const MISS: Point = { x: 412, y: 242 };
const MISS_OVER_SHOULDER: Point = { x: 384, y: 238 };

const SPOT = { jab: "face", cross: "face", hook: "face", dig: "ribs", body: "ribs", uppercut: "chin", overhand: "temple" } as const;
/** Where the middle of the glove sits relative to the spot it is pressed into. */
const APPROACH: Record<Blow, Point> = {
  jab: { x: -1, y: 0 }, cross: { x: -1, y: 0 }, hook: { x: -0.9, y: -0.1 }, dig: { x: -0.9, y: 0.1 }, body: { x: -0.9, y: 0.2 }, uppercut: { x: -0.75, y: 0.3 }, overhand: { x: -0.45, y: -0.6 },
};

export function createFighters(reducedMotion: boolean): Fighters {
  const createOpponent = (index: number) =>
    new Figure(OPPONENTS[index % OPPONENTS.length], WORLD.opponentX, -1, reducedMotion);
  const player = new Figure(PLAYER, WORLD.playerX, 1, reducedMotion);
  let opponentIndex = 0;
  let opponent = createOpponent(0);
  let next: Figure | null = null;
  const landed: Point = { x: 610, y: 330 };
  const scratch: Point = { x: 0, y: 0 };
  let lastBlow: Blow | null = null;
  let lastPunch: readonly Key[] | null = null;
  let stance: Defense = "right";
  let lastTime = 0;
  /** Punch clock of the opponent; see WOUND. */
  let thrown = 0;
  let punching = false;
  /** The player has left the line of fire, so the punch goes on to where the head was. */
  let dodged = false;
  let opponentInFront = false;

  function reset(state: GameState): void {
    opponentIndex = state.opponent;
    opponent = createOpponent(opponentIndex);
    next = null;
    punching = dodged = opponentInFront = false;
    player.play(player.moves.rest, 0.3);
  }

  function throwPunch(kind: AttackKind): void {
    punching = true;
    dodged = false;
    thrown = 0;
    opponent.play(opponent.moves.punch[kind], 0.14, true);
    if (player.track === player.moves.touch) player.play(player.moves.rest, 0.2);
  }

  function aimOpponent(): void {
    player.spot("face", scratch);
    scratch.x += KNUCKLES * 0.7;
    opponent.aimAt(scratch);
  }

  /** Runs a figure straight to its contact drawing, leaving the smear of how it got there. */
  function snap(figure: Figure, seconds: number, heat: number): void {
    const steps = 6;
    for (let i = 0; i < steps; i++) figure.advance(seconds / steps, heat, 0);
  }

  function followUp(punch: Action, finish: boolean, heavy: boolean, state: GameState): void {
    land(PUNCH[punch], finish ? player.moves.counter : player.moves.followUp, heavy, state);
  }

  function counter(event: Extract<CombatEvent, { type: "counter" }>, state: GameState): void {
    const { quality } = event;
    const answers = ANSWERS[stance][quality];
    const vary = answers[0] === lastBlow || (quality === "clean" && state.counters % 3 === 0);
    const blow = counters.get(event) ?? answers[vary ? 1 : 0];
    counters.set(event, blow);
    land(blow, player.moves.counter, quality === "perfect", state);
  }

  function land(blow: Blow, moves: Record<Blow, readonly Key[]>, heavy: boolean, state: GameState): void {
    lastBlow = blow;
    opponent.spot(SPOT[blow], landed);
    const from = APPROACH[blow];
    const press = KNUCKLES * 0.8 * PLAYER.build.scale;
    player.aimAt({ x: landed.x + from.x * press, y: landed.y + from.y * press });
    opponentInFront = false;
    punching = false;
    player.extension = EXTENSION[blow];
    player.play(moves[blow], CONTACT);
    lastPunch = moves[blow];
    // A hair past the contact key, so rounding can never leave it one drawing short.
    snap(player, CONTACT + 0.001, state.heat);
    opponent.play(opponent.moves.recoil[blow], heavy ? 0.14 : 0.16);
    opponent.dropArms();
    opponent.impact = SPOT[blow] === "ribs" ? 0 : 1;
    opponent.jolt = JOLT[blow];
  }

  function playerSmear(): Hand | null {
    const { track, time, moves } = player;
    if (track === moves.whiff) return "far";
    if (time > 0.2 || !lastBlow || track !== lastPunch) return null;
    return LEAD.has(lastBlow) ? "far" : "near";
  }

  function takeHit(state: GameState): void {
    const { kind } = state.attack;
    aimOpponent();
    opponent.time = 1;
    snap(opponent, reducedMotion ? 0 : 0.03, state.heat);
    // From here the punch plays out in real time from its landed drawing.
    punching = false;
    player.spot("face", landed);
    player.play(player.moves.taken[kind], 0.12);
    player.impact = 1;
    opponentInFront = true;
  }

  return {
    handle(event: CombatEvent, state: GameState) {
      switch (event.type) {
        case "attack":
          throwPunch(event.attack.kind);
          break;
        case "dodge":
          stance = event.defense;
          dodged = true;
          opponentInFront = false;
          player.play(player.moves.dodge[event.defense], 0.13);
          break;
        case "counter":
          counter(event, state);
          break;
        case "follow-up":
          followUp(event.punch, event.finish, event.quality === "perfect" || event.name !== null, state);
          break;
        case "hit":
          takeHit(state);
          break;
        case "miss":
          if (event.reason === "whiff") {
            player.play(player.moves.whiff, 0.07);
          } else {
            punching = false;
            player.play(player.moves.rest, 0.28);
            opponent.play(opponent.moves.rest, 0.34);
          }
          break;
        case "entrance":
          opponent = next ?? createOpponent(event.opponent);
          opponentIndex = event.opponent;
          next = null;
          break;
        case "over":
          punching = false;
          player.play(player.moves.kneel, 0.25);
          opponent.play(opponent.moves.victory, 0.3);
      }
    },

    update(dt, state) {
      const restarted = state.time < lastTime;
      const wrongFoe = state.phase !== "knockdown" && state.opponent !== opponentIndex;
      if (restarted || wrongFoe) reset(state);
      lastTime = state.time;

      player.tired = clamp(1 - state.pressure / T.PRESSURE_START);
      opponent.battered = clamp(state.damage / T.KNOCKDOWN_COUNTERS);
      opponent.tired = opponent.battered * 0.8;

      if (state.phase === "knockdown") {
        interlude(dt, state);
        return;
      }
      if (!bellRung(state)) {
        if (!reducedMotion && player.track !== player.moves.touch) {
          for (const [figure, side] of [[player, -1], [opponent, 1]] as const) {
            figure.play(figure.moves.touch, 0.3);
            figure.aimAt({ x: 503 + side * KNUCKLES, y: 262 });
          }
        }
      } else if (state.phase === "telegraph" && !punching) throwPunch(state.attack.kind);
      if (punching) {
        if (state.phase === "telegraph") {
          const progress = 1 - state.phaseTime / state.phaseDuration;
          const strike = Math.max(0.5, 1 - STRIKE_SECONDS / state.phaseDuration);
          thrown = progress < strike
            ? (WOUND * progress) / strike
            : mix(WOUND, 1, (progress - strike) / (1 - strike));
        } else if (thrown < 1) {
          // Dodged early: the opening is already on, so the punch is hurried past.
          thrown = Math.min(1, thrown + dt * (thrown < WOUND ? 11 : (1 - WOUND) / HURRIED_SECONDS));
        } else {
          thrown = Math.min(2, thrown + dt * 3.2);
        }
        if (dodged) opponent.aimAt(stance === "right" ? MISS_OVER_SHOULDER : MISS);
        else aimOpponent();
        opponent.time = reducedMotion ? (thrown < WOUND ? 0.24 : thrown < 1 ? WOUND : thrown) : thrown;
      } else if (opponent.driven && state.phase === "recover") {
        // A punch that landed: finish the follow-through, then go home.
        opponent.play(opponent.moves.rest, 0.5);
      }

      // Pull back into the next punch's loaded pose during its travel time.
      // Impact still owns the contact drawing, including on replay.
      const nextPunch = state.queue[0];
      if (!reducedMotion && state.phase === "recover" && nextPunch) {
        const track = player.moves.followUp[PUNCH[nextPunch.punch]];
        if (!player.driven) player.play(track, T.PUNCH_SECONDS[nextPunch.punch] * 0.8, true);
      } else if (player.driven) player.play(player.moves.rest, 0.15);
      player.striking = playerSmear();
      opponent.striking = opponent.driven && thrown > WOUND ? (state.attack.kind === "right-straight" ? "far" : "near") : null;

      const resting = player.track === player.moves.rest || player.track === player.moves.touch || player.time > 0.6;
      player.advance(dt, state.heat, state.phase === "over" ? 0.25 : resting ? 1 : 0.2);
      opponent.advance(dt, state.heat, punching ? 0.25 : 1);
    },

    contact: () => landed,

    draw(context, inks) {
      const [back, front] = opponentInFront ? [player, opponent] : [opponent, player];
      next?.draw(context, inks);
      back.draw(context, inks);
      front.draw(context, inks);
    },
  };

  /** Played against the state's own clock, so it lands on time whatever slow motion does to `dt`. */
  function interlude(dt: number, state: GameState): void {
    const since = T.KNOCKDOWN_SECONDS - state.phaseTime;
    if (opponent.track !== opponent.moves.fall) {
      opponent.play(opponent.moves.fall, 0.12);
    }
    opponent.time = Math.max(opponent.time, since - dt);
    if (since < RAISE) player.time = Math.min(0.1, CONTACT + since) - dt;
    else if (player.track !== player.moves.triumph) player.play(player.moves.triumph, 0.2);
    opponent.tired = 0;
    opponent.striking = null;
    player.striking = playerSmear();
    opponent.hauled = clamp((since - HAUL.from) / (reducedMotion ? 0.001 : HAUL.to - HAUL.from));
    opponent.advance(dt, 0, 0);
    player.advance(dt, 0, 0.3);
    if (since < WALK.from) return;
    next ??= createOpponent(state.opponent + 1);
    walkIn(next, clamp((since - WALK.from) / (WALK.to - WALK.from)));
    next.advance(dt, 0, 0.4);
  }

  /** Feet plant and pass under a body that never stops, and arrive exactly in the guard. */
  function walkIn(figure: Figure, progress: number): void {
    const gone = reducedMotion ? 0 : WALK.distance * (1 - easeInOut(0.5 + progress / 2) * 2 + 1);
    const { guard } = figure.moves;
    const left = clamp(gone / 90);
    const foot = (phase: number): [number, number] => {
      const turn = (((phase % 1) + 1) % 1) * 2;
      return turn < 1 ? [STEP / 2 - turn * STEP, 0] : [(turn - 1.5) * STEP, Math.sin((turn - 1) * Math.PI) * 16];
    };
    const [slideF, liftF] = foot(-gone / (2 * STEP) + 0.25);
    const [slideR, liftR] = foot(-gone / (2 * STEP) + 0.75);
    figure.play([{
      at: 0,
      ease: easeInOut,
      pose: {
        ...guard,
        travel: -gone,
        lean: guard.lean + 0.08 * left,
        nearX: mix(guard.nearX, 16, left), nearY: mix(guard.nearY, 44, left),
        farX: mix(guard.farX, 50, left), farY: mix(guard.farY, 40, left),
        footF: guard.footF * (1 - left * 0.6) + slideF, footR: guard.footR * (1 - left * 0.6) + slideR,
        liftF: liftF * left, liftR: liftR * left,
      },
    }], 0.001);
  }
}
