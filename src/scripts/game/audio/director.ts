import type { CombatEvent, GameState } from "../combat.ts";
import { LANDING } from "../render/fighter-moves.ts";
import { T } from "../tuning.ts";
import { Crowd, excitement, type Recordings } from "./crowd.ts";
import * as kit from "./kit.ts";
import type { Mix } from "./mix.ts";
import { Band, chainStep, LEAD_IN_BEATS, quantise, type Note } from "./score.ts";

/** Music is written this far ahead, enough to ride out a dropped frame or six. */
const LOOKAHEAD = 0.12;
/** Kicks land on sixteenths of the triplet grid: never more than about 80 ms after the punch. */
const STAB_GRID = 1 / 6;
/** A dodge with less than this left on the punch is one the house felt. */
const NEAR_MISS = 0.12;
/** The bell gets the room to itself before the band comes in. */
const BELL_ALONE = 0.75;
/** Seconds the roll may drift from the fight before it is worth restarting. */
const ROLL_SLACK = 0.08;
/** What is left of the interlude when the fallen man's back hits the canvas. */
const LANDS_AT = T.KNOCKDOWN_SECONDS - LANDING;
/** Losing a shorter chain than this is not worth a sound. */
const CHAIN_WORTH_LOSING = 3;

/**
 * Turns the fight into sound on any audio context, live or offline. Everything
 * is timed on the audio clock; the caller only has to keep calling `update`.
 */
export class Director {
  readonly mix: Mix;
  private readonly crowd: Crowd;
  private band: Band;
  /** What the band is playing through. Swapped for a new one to cut them off mid-phrase. */
  private stage: GainNode;
  /** When the next unwritten beat starts, or null while the band is resting. */
  private nextBeat: number | null = null;
  private roll: Note[] | null = null;
  private punch: GainNode | null = null;
  /** The last frame's view, for judging how close a dodge was and what a mistake cost. */
  private fuse = 0;
  private phaseTime = 0;
  private chain = 0;

  constructor(mix: Mix, recordings: Recordings, seed: number) {
    this.mix = mix;
    this.crowd = new Crowd(this.mix, recordings);
    this.band = new Band(seed);
    this.stage = this.newStage();
  }

  /** A new bout. `ring` is false when the sound is switched on partway through one. */
  begin(state: GameState, seed: number, ring: boolean): void {
    this.cut();
    this.band = new Band(seed);
    this.chain = state.chain;
    this.nextBeat = this.mix.now + (ring ? BELL_ALONE : 0.05);
    if (!ring) return;
    kit.ringBell(this.mix, 1);
    this.crowd.cheer(0.4, 0.3, 0.8);
    // The opening punch is already on its way at the bell, without an event.
    if (state.phase === "telegraph") this.punch = kit.incoming(this.mix, state.attack.kind, state.phaseTime);
  }

  event(event: CombatEvent, state: GameState): void {
    const { mix, crowd, band } = this;
    switch (event.type) {
      case "attack":
        this.punch = kit.incoming(mix, event.attack.kind, state.phaseDuration);
        break;
      case "dodge":
        this.dropPunch();
        kit.slip(mix, event.defense);
        if (this.fuse < NEAR_MISS) crowd.gasp(0.7);
        break;
      case "counter":
        if (event.quality === "perfect") {
          mix.dip(0.45);
          kit.perfectHit(mix, band.key + 36 + chainStep(state.chain));
          this.answer();
          crowd.cheer(0.3 + excitement(state.heat, state.chain) * 0.4, 0.05, 0.35);
        } else {
          mix.dip(0.6);
          kit.cleanHit(mix);
        }
        break;
      case "follow-up": {
        const pitch = band.key + 36 + chainStep(state.combo.length + 1);
        mix.dip(event.finish ? 0.45 : 0.7);
        if (event.finish) kit.perfectHit(mix, pitch);
        else kit.comboHit(mix, pitch, event.quality === "perfect", event.punch === "duck");
        if (event.name) {
          this.answer();
          this.play({ instrument: "crash", at: 0, velocity: 0.8, pitches: [], length: 0 }, mix.now);
        }
        if (event.finish) crowd.cheer(event.name ? 1.1 : 0.6, 0.05, 0.5);
        break;
      }
      case "hit":
        this.dropPunch();
        mix.dip(0.3);
        mix.stun();
        kit.takenHit(mix);
        this.breakChain();
        crowd.gasp(1);
        break;
      case "miss":
        if (event.reason === "whiff") kit.whiff(mix);
        this.breakChain();
        break;
      case "knockdown":
        this.cut();
        this.roll = null;
        kit.fallOff(mix, this.stage, mix.now, band.stab());
        this.play({ instrument: "crash", at: 0, velocity: 1, pitches: [], length: 0 }, mix.now);
        kit.ringBell(mix, 1);
        crowd.cheer(2.3, 0.25, 1.2);
        crowd.whistle(0.7);
        crowd.whistle(1.25);
        break;
      case "entrance":
        crowd.cheer(0.6, 0.15, 0.6);
        break;
      case "over":
        this.cut();
        kit.ringBell(mix, 3);
        kit.fallOff(mix, this.stage, mix.now, band.stab());
        crowd.cheer(1.1, 0.4, 1.2);
        break;
    }
    this.chain = state.chain;
  }

  /** Call every frame of the bout. */
  update(state: GameState): void {
    if (state.phase === "telegraph") this.fuse = state.phaseTime;
    this.crowd.follow(excitement(state.heat, state.chain));
    const { now } = this.mix;
    if (state.phase === "knockdown") {
      // Heard when it is seen, through the slow motion and any pause.
      if (this.phaseTime > LANDS_AT && state.phaseTime <= LANDS_AT) kit.floorFall(this.mix);
      this.rollIn(state.phaseTime, now);
    }
    this.phaseTime = state.phaseTime;
    if (this.nextBeat === null) {
      if (state.phase === "knockdown" || state.phase === "over") return;
      // Muted through the lead-in, so nothing counted the band back in.
      this.nextBeat = now;
    }
    // After a stall, rejoin on the beat rather than playing everything missed.
    if (this.nextBeat < now) this.nextBeat = quantise(now, this.nextBeat, 60 / this.band.tempo);
    while (this.nextBeat < now + LOOKAHEAD) {
      const notes = this.band.beat(state);
      const beat = 60 / this.band.tempo;
      for (const note of notes) this.play(note, this.nextBeat, beat);
      this.nextBeat += beat;
    }
  }

  /** Times the tom roll to end exactly as the next opponent steps in. */
  private rollIn(remaining: number, now: number): void {
    // A pause holds the fight for longer than it holds the band. Stop, and pick the roll up when it moves again.
    if (this.nextBeat !== null && this.nextBeat - now < remaining - ROLL_SLACK) this.cut();
    const beat = 60 / this.band.tempo;
    const moving = remaining < this.phaseTime;
    if (this.nextBeat !== null || !moving || remaining > LEAD_IN_BEATS * beat) return;
    this.nextBeat = now + remaining;
    const start = this.nextBeat - LEAD_IN_BEATS * beat;
    this.roll ??= this.band.leadIn();
    for (const note of this.roll) if (start + note.at * beat >= now) this.play(note, start, beat);
  }

  /** The brass comes in behind a perfect counter, on the nearest grid line ahead. */
  private answer(): void {
    const { now } = this.mix;
    const at = this.nextBeat === null ? now : quantise(now, this.nextBeat, (60 / this.band.tempo) * STAB_GRID);
    kit.stab(this.mix, this.stage, at, this.band.stab());
  }

  private breakChain(): void {
    if (this.chain >= CHAIN_WORTH_LOSING) kit.chainBreak(this.mix, this.band.key + 24 + chainStep(this.chain) % 12);
  }

  private play(note: Note, start: number, beat = 60 / this.band.tempo): void {
    kit.play(this.mix, this.stage, note, start + note.at * beat, beat);
  }

  /** The punch has landed or gone past, or a pause has pulled it out of time, so its approach stops. */
  dropPunch(): void {
    this.punch?.gain.setTargetAtTime(0, this.mix.now, 0.015);
    this.punch = null;
  }

  /** Silences the band, including anything already written, and leaves them resting. */
  private cut(): void {
    this.dropPunch();
    this.stage.gain.setTargetAtTime(0, this.mix.now, 0.02);
    this.stage = this.newStage();
    this.nextBeat = null;
  }

  private newStage(): GainNode {
    const stage = this.mix.context.createGain();
    stage.connect(this.mix.music);
    return stage;
  }
}
