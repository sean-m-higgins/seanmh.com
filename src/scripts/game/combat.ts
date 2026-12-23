import { matchingCombo } from "./combos.ts";
import { opponentAt } from "./roster.ts";
import { T } from "./tuning.ts";

export type AttackKind = "left-straight" | "right-straight" | "hook";
export type Defense = "left" | "right" | "duck";
export type Action = Defense | "counter";
export type CombatPhase = "telegraph" | "counter" | "recover" | "knockdown" | "over";

export interface Attack {
  kind: AttackKind;
  defense: Defense;
  cue: "←" | "→" | "↓";
}

export interface GameState {
  phase: CombatPhase;
  phaseTime: number;
  phaseDuration: number;
  attack: Attack;
  score: number;
  chain: number;
  maxChain: number;
  pressure: number;
  counters: number;
  perfects: number;
  hits: number;
  attacks: number;
  heat: number;
  time: number;
  flurryLeft: number;
  /** Last random slot before the opponent's preference is applied. */
  lastDraw: number;
  /** How many opponents have been put down so far; also the index of the current one. */
  opponent: number;
  /** Notches on the current opponent: one a counter, more for a finisher. */
  damage: number;
  /** A counter has landed and he has not got his hands back up. */
  open: boolean;
  /** Follow-ups landed since that counter. */
  combo: Action[];
  /** Follow-ups pressed before the last punch was out of the way. */
  queue: { punch: Action; at: number; crisp: boolean }[];
  lastPress: number;
  comboPoints: number;
  followUps: number;
  /** Most punches landed on one opening, the counter included. */
  bestCombo: number;
}

export type CombatEvent =
  | { type: "attack"; attack: Attack; flurry: boolean }
  | { type: "dodge"; defense: Defense }
  | { type: "counter"; quality: "clean" | "perfect"; points: number }
  | {
    type: "follow-up"; punch: Action; quality: "clean" | "perfect"; points: number;
    /** The last one there is room for. `name` is set when they made up a known combination. */
    finish: boolean; name: string | null;
    /** Points for every follow-up in this combination so far. */
    total: number;
  }
  | { type: "broken" }
  | { type: "hit"; reason: "wrong" | "early" | "late" }
  | { type: "miss"; reason: "whiff" | "opening" }
  | { type: "knockdown"; opponent: number }
  | { type: "entrance"; opponent: number }
  | { type: "over" };

export const ATTACKS: readonly Attack[] = [
  { kind: "left-straight", defense: "right", cue: "→" },
  { kind: "right-straight", defense: "left", cue: "←" },
  { kind: "hook", defense: "duck", cue: "↓" },
];

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * clamp01(amount);

function chooseAttack(state: GameState, rand: () => number): Attack {
  // Preserve the original draw and reroll sequence. Flurries share this random
  // stream, so changing its cadence would also change the pace of seeded bouts.
  const roll = rand();
  const slot = Math.floor(roll * ATTACKS.length);
  state.lastDraw = slot === state.lastDraw ? (slot + 1 + Math.floor(rand() * 2)) % ATTACKS.length : slot;

  const last = state.attack.defense;
  const preferred = opponentAt(state.opponent).after[last];
  const [first, second] = ATTACKS.filter((attack) => attack.defense !== last);
  if (!preferred) return roll < 0.5 ? first : second;
  const firstChance = first.defense === preferred ? T.SIGNATURE_CHANCE : 1 - T.SIGNATURE_CHANCE;
  return roll < firstChance ? first : second;
}

/**
 * 0 at the opening bell, 1 once the warmup has fully burned off. The curve is
 * eased rather than linear so the help persists through the opening exchanges
 * and then falls away quickly, instead of thinning out from the first second.
 */
function warmProgress(state: GameState): number {
  const x = clamp01(state.time / T.WARMUP_SECONDS);
  return Math.pow(x, T.WARMUP_CURVE);
}

/**
 * The heat the *timing windows* see. Early in a bout this sits below the
 * fighter's real heat, which keeps telegraphs slow and the defense window wide
 * while the player finds the reads. It is purely a function of elapsed time, so
 * every player gets the same easing and the leaderboard stays comparable.
 */
export function easedHeat(state: GameState): number {
  return state.heat * mix(T.WARMUP_HEAT_SCALE, 1, warmProgress(state));
}

function telegraphDuration(heat: number): number {
  return mix(T.TELEGRAPH_SLOW, T.TELEGRAPH_FAST, heat);
}

/**
 * How long the slip/duck window stays open at the end of a telegraph. During
 * the warmup a floor holds it open across almost the whole telegraph, so
 * reacting quickly to a correct read cannot be punished as an early press.
 */
export function defenseWindow(state: GameState): number {
  const base = mix(T.DEFENSE_WINDOW_SLOW, T.DEFENSE_WINDOW_FAST, easedHeat(state));
  const floor = state.phaseDuration * mix(T.WARMUP_WINDOW_FRACTION, 0, warmProgress(state));
  return Math.max(base, floor);
}

/** False from the moment a bout is set up until its first step: the fighters are only facing off. */
export const bellRung = (state: GameState): boolean => state.time > 0;

export function defenseIsOpen(state: GameState): boolean {
  return state.phase === "telegraph" && state.phaseTime <= defenseWindow(state);
}

function counterWindow(state: GameState): number {
  const base = mix(T.COUNTER_WINDOW_SLOW, T.COUNTER_WINDOW_FAST, easedHeat(state));
  return base * mix(T.WARMUP_COUNTER_BONUS, 1, warmProgress(state));
}

function beginAttack(state: GameState, rand: () => number, flurry: boolean): CombatEvent {
  const attack = chooseAttack(state, rand);
  state.attack = attack;
  state.phase = "telegraph";
  state.phaseDuration = telegraphDuration(easedHeat(state));
  state.phaseTime = state.phaseDuration;
  state.attacks++;
  return { type: "attack", attack, flurry };
}

export function newBout(rand: () => number): GameState {
  const lastDraw = Math.floor(rand() * ATTACKS.length);
  return {
    phase: "telegraph",
    phaseTime: T.TELEGRAPH_SLOW,
    phaseDuration: T.TELEGRAPH_SLOW,
    attack: ATTACKS[lastDraw],
    score: 0,
    chain: 0,
    maxChain: 0,
    pressure: T.PRESSURE_START,
    counters: 0,
    perfects: 0,
    hits: 0,
    attacks: 1,
    heat: 0,
    time: 0,
    flurryLeft: 0,
    lastDraw,
    opponent: 0,
    damage: 0,
    open: false,
    combo: [],
    queue: [],
    lastPress: 0,
    comboPoints: 0,
    followUps: 0,
    bestCombo: 0,
  };
}

function loseChain(state: GameState): void {
  state.chain = 0;
}

const chainMultiplier = (chain: number): number => Math.min(T.CHAIN_CAP, 1 + Math.max(0, chain - 1) * T.CHAIN_STEP);

function closeCombo(state: GameState): void {
  state.open = false;
  state.combo = [];
  state.queue = [];
}

function recover(state: GameState, seconds: number): void {
  state.phase = "recover";
  state.phaseDuration = seconds;
  state.phaseTime = seconds;
}

function wound(state: GameState, notches: number, events: CombatEvent[]): void {
  state.damage = Math.min(T.KNOCKDOWN_COUNTERS, state.damage + notches);
  if (state.damage < T.KNOCKDOWN_COUNTERS) return;
  closeCombo(state);
  state.flurryLeft = 0;
  state.phase = "knockdown";
  state.phaseDuration = T.KNOCKDOWN_SECONDS;
  state.phaseTime = state.phaseDuration;
  events.push({ type: "knockdown", opponent: state.opponent });
}

function takeHit(state: GameState, reason: "wrong" | "early" | "late", events: CombatEvent[]): void {
  state.hits++;
  state.pressure = Math.max(0, state.pressure - T.HIT_DAMAGE);
  state.heat = Math.max(0, state.heat - T.HEAT_HIT_LOSS);
  state.flurryLeft = 0;
  loseChain(state);
  closeCombo(state);
  recover(state, T.RECOVER_HIT);
  events.push({ type: "hit", reason });
}

function miss(state: GameState, reason: "whiff" | "opening", events: CombatEvent[]): void {
  state.pressure = Math.max(0, state.pressure - (reason === "whiff" ? T.WHIFF_DAMAGE : 0));
  state.heat = Math.max(0, state.heat - T.HEAT_MISS_LOSS);
  loseChain(state);
  closeCombo(state);
  events.push({ type: "miss", reason });
}

function resolveCounter(state: GameState, events: CombatEvent[]): void {
  const perfect = state.phaseTime >= T.PERFECT_MIN && state.phaseTime <= T.PERFECT_MAX;
  const quality = perfect ? "perfect" : "clean";
  state.chain++;
  state.maxChain = Math.max(state.maxChain, state.chain);
  const points = Math.round(T.SCORE_BASE * (perfect ? 1.5 : 1) * chainMultiplier(state.chain));
  state.score += points;
  state.counters++;
  if (perfect) state.perfects++;
  state.pressure = Math.min(T.PRESSURE_MAX, state.pressure + (perfect ? T.PERFECT_GAIN : T.CLEAN_GAIN));
  const gain = (perfect ? T.HEAT_PERFECT : T.HEAT_CLEAN) * mix(T.WARMUP_GAIN_SCALE, 1, warmProgress(state));
  state.heat = Math.min(1, state.heat + gain);
  recover(state, state.flurryLeft > 0 ? T.RECOVER_FLURRY : T.RECOVER_NORMAL);
  state.open = true;
  state.combo = [];
  state.comboPoints = 0;
  state.lastPress = state.time;
  state.bestCombo = Math.max(state.bestCombo, 1);
  events.push({ type: "counter", quality, points });
  wound(state, 1, events);
}

/** True while another punch would land. */
export const canFollowUp = (state: GameState): boolean => state.phase === "recover" && state.open;

function queuePunch(state: GameState, punch: Action): void {
  if (state.combo.length + state.queue.length >= T.COMBO_LENGTH) return;
  if (!state.combo.length && !state.queue.length) {
    // Continue counting from the counter, including the wait for this press.
    state.phaseTime += T.COMBO_SECONDS - state.phaseDuration;
    state.phaseDuration = T.COMBO_SECONDS;
  }
  const since = state.time - state.lastPress;
  state.lastPress = state.time;
  const at = (state.queue.at(-1)?.at ?? state.time) + T.PUNCH_SECONDS[punch];
  state.queue.push({ punch, at, crisp: since >= T.BEAT_MIN - 1e-9 && since <= T.BEAT_MAX });
}

/** Each glove has to arrive before the opening shuts. A wrong sequence ends it. */
function followUp(state: GameState, events: CombatEvent[]): void {
  const { punch, crisp } = state.queue.shift()!;
  state.combo.push(punch);
  const match = matchingCombo(state.combo);
  if (!match) {
    state.combo.pop();
    state.open = false;
    state.queue = [];
    events.push({ type: "broken" });
    return;
  }
  state.followUps++;
  state.bestCombo = Math.max(state.bestCombo, state.combo.length + 1);
  const finish = match.punches.length === state.combo.length;
  const name = finish ? match.name : null;
  const base = finish ? T.NAMED_BASE : T.FOLLOW_UP_BASE;
  const points = Math.round(base * (crisp ? 1.5 : 1) * chainMultiplier(state.chain));
  state.score += points;
  state.comboPoints += points;
  state.pressure = Math.min(T.PRESSURE_MAX, state.pressure + (crisp ? T.CRISP_GAIN : T.FOLLOW_UP_GAIN) + (name ? T.NAMED_GAIN : 0));
  // Hitting a man in the middle of a flurry puts him off the rest of it.
  state.flurryLeft = 0;
  if (finish) recover(state, T.COMBO_RECOVER);
  events.push({ type: "follow-up", punch, quality: crisp ? "perfect" : "clean", points, finish, name, total: state.comboPoints });
  if (!finish) return;
  state.open = false;
  state.queue = [];
  wound(state, T.NAMED_DAMAGE, events);
}

/**
 * Whether a press belongs to the exchange just finished: thrown after a finisher,
 * or a breath too late. The right answer to his next punch always counts, however quick.
 */
function isSpent(state: GameState, action: Action): boolean {
  if (!state.open && state.combo.length === 0) return false;
  return state.phase === "recover"
    || (state.phase === "telegraph" && state.phaseDuration - state.phaseTime < T.COMBO_LATE
      && !(action === state.attack.defense && defenseIsOpen(state)));
}

function scheduleNext(state: GameState, rand: () => number, events: CombatEvent[]): void {
  let flurry = state.flurryLeft > 0;
  if (flurry) {
    state.flurryLeft--;
  } else if (state.heat > 0.3 && rand() < 0.12 + state.heat * 0.34) {
    state.flurryLeft = state.heat > 0.72 && rand() < 0.42 ? 2 : 1;
    flurry = true;
    state.flurryLeft--;
  }
  events.push(beginAttack(state, rand, flurry));
}

/**
 * The interlude after a knockdown. The bout clock and the pressure drain both
 * stop, and input is ignored, so it is worth no points and costs none: scores
 * stay comparable with bouts recorded before knockdowns existed.
 */
function stepKnockdown(state: GameState, dt: number, rand: () => number): CombatEvent[] {
  state.phaseTime -= dt;
  if (state.phaseTime > 0) return [];
  state.opponent++;
  state.damage = 0;
  const events: CombatEvent[] = [{ type: "entrance", opponent: state.opponent }];
  scheduleNext(state, rand, events);
  return events;
}

/** Advances the pure combat state by one fixed simulation step. */
export function stepCombat(state: GameState, dt: number, actions: Action[], rand: () => number): CombatEvent[] {
  if (state.phase === "over") return [];
  if (state.phase === "knockdown") return stepKnockdown(state, dt, rand);
  const events: CombatEvent[] = [];

  // Input is judged before the clock moves, against the state that was on
  // screen when the key went down.
  for (const action of actions) {
    if (canFollowUp(state)) {
      queuePunch(state, action);
      continue;
    }
    if (isSpent(state, action)) continue;
    if (action === "counter") {
      if (state.phase === "counter") resolveCounter(state, events);
      else miss(state, "whiff", events);
      // That counter put them down; anything pressed behind it is dropped.
      if (state.damage >= T.KNOCKDOWN_COUNTERS) return events;
      continue;
    }
    if (state.phase !== "telegraph") continue;
    if (state.phaseTime > defenseWindow(state)) {
      takeHit(state, "early", events);
    } else if (action !== state.attack.defense) {
      takeHit(state, "wrong", events);
    } else {
      closeCombo(state);
      state.phase = "counter";
      state.phaseDuration = counterWindow(state);
      state.phaseTime = state.phaseDuration;
      events.push({ type: "dodge", defense: action });
    }
  }

  // A hair of slack, or rounding could hold a punch back one step.
  if (canFollowUp(state) && state.queue.length && state.queue[0].at <= state.time + 1e-9) {
    followUp(state, events);
    if (state.damage >= T.KNOCKDOWN_COUNTERS) return events;
  }

  state.time += dt;
  const drain = T.PRESSURE_DRAIN + easedHeat(state) * T.PRESSURE_DRAIN_HEAT
    + Math.min(T.PRESSURE_DRAIN_TIME_MAX, state.time * T.PRESSURE_DRAIN_TIME);
  state.pressure = Math.max(0, state.pressure - drain * dt);

  state.phaseTime -= dt;
  // A queued glove arriving exactly at the deadline resolves at the start of that tick.
  if (state.phaseTime <= (state.queue.length ? -1e-9 : 0)) {
    if (state.phase === "telegraph") {
      takeHit(state, "late", events);
    } else if (state.phase === "counter") {
      miss(state, "opening", events);
      recover(state, state.flurryLeft > 0 ? T.RECOVER_FLURRY : T.RECOVER_NORMAL);
    } else if (state.phase === "recover") {
      state.queue = [];
      scheduleNext(state, rand, events);
    }
  }

  if (state.pressure <= 0) {
    state.phase = "over";
    events.push({ type: "over" });
  }
  return events;
}

export function formatMultiplier(chain: number): string {
  return chainMultiplier(chain).toFixed(1);
}
