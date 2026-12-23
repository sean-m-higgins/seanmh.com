import { ATTACKS, stepCombat, type Action, type Attack, type CombatEvent, type GameState } from "./combat.ts";
import { COMBINATIONS, PUNCH, type Combination } from "./combos.ts";
import { T } from "./tuning.ts";

export const DEFENSE_NAMES = { left: "Slip left", right: "Slip right", duck: "Duck" };
const KEYS = { left: "left", right: "right", duck: "down", counter: "space" };


export function sequence(combo: Combination, touch: boolean, from = 0): string {
  return combo.punches.slice(from).map((action) => (touch ? PUNCH : KEYS)[action]).join(" · ");
}

/** One drill repeats the same exchange, keeping the bout's real input windows and punch queue. */
export class Drill {
  readonly label: string;
  reps = 0;
  private readonly attack: Attack;
  private readonly combo?: Combination;
  private feedback = "";

  constructor(id: string) {
    this.combo = COMBINATIONS.find((combo) => combo.name === id);
    // Always open a combination off a duck so the player can focus on the hands.
    const attack = ATTACKS.find((attack) => attack.kind === (this.combo ? "hook" : id));
    if (!attack) throw new Error("Unknown drill");
    this.attack = attack;
    this.label = this.combo?.name ?? DEFENSE_NAMES[attack.defense];
  }

  reset(state: GameState): void {
    this.reps = 0;
    this.feedback = "";
    state.attack = this.attack;
    state.pressure = T.PRESSURE_MAX;
  }

  step(state: GameState, actions: Action[], rand: () => number): CombatEvent[] {
    // A rep can take at most a defense, a counter and the full set of follow-ups.
    // Bound even a burst of whiffs so a drill can never reach the final bell.
    const limit = T.COMBO_LENGTH + 2;
    const events = stepCombat(state, T.DT, actions.length > limit ? actions.slice(0, limit) : actions, rand);
    state.damage = state.score = state.heat = state.chain = 0;
    state.pressure = T.PRESSURE_MAX;
    for (const event of events) {
      if (event.type === "attack") {
        event.attack = state.attack = this.attack;
        if (this.combo && !this.feedback) this.feedback = "Combo timed out.";
      } else if (event.type === "broken" && this.combo) {
        this.feedback = "Wrong order.";
      } else if (event.type === "hit") {
        this.feedback = { early: "Wait for solid red.", late: "Move sooner.", wrong: "Wrong way." }[event.reason];
      } else if (event.type === "miss") {
        this.feedback = event.reason === "opening" ? "Counter sooner." : "Defend first.";
      } else if (event.type === "dodge") {
        this.feedback = "";
      } else if (event.type === "counter" && !this.combo) {
        this.reps++;
        this.feedback = event.quality === "perfect" ? "Perfect!" : "Clean counter.";
      } else if (event.type === "follow-up" && this.combo) {
        if (event.name === this.combo.name) {
          this.reps++;
          this.feedback = this.label + " landed!";
        } else if (this.combo.punches[state.combo.length - 1] !== event.punch) {
          this.feedback = "Wrong order.";
        }
      }
    }
    return events;
  }

  hint(state: GameState, touch: boolean): string {
    if (state.phase === "counter") return touch ? "Tap counter now." : "Counter now. Press space.";
    if (this.combo && !this.feedback) {
      if (state.phase === "recover") {
        const entered = state.combo.length + state.queue.length;
        if (state.queue.some(({ punch }, i) => punch !== this.combo!.punches[state.combo.length + i])) return "Wrong order.";
        const remaining = this.combo.punches.slice(entered).reduce((sum, punch) => sum + T.PUNCH_SECONDS[punch], 0);
        const left = state.phaseTime - ((state.queue.at(-1)?.at ?? state.time) - state.time);
        if (left + 1e-9 < remaining && entered) return "Too late. Start the combo sooner.";
        return sequence(this.combo, touch, entered) || "In flight…";
      }
      return "Duck, counter. " + sequence(this.combo, touch);
    }
    const move = DEFENSE_NAMES[this.attack.defense];
    return this.feedback ? this.feedback + " " + move + " again." : move + " on red. Counter on gold.";
  }
}

/** A native modal can sit above either the title or the paused bout. Back restores that screen. */
export function pickDrill(start: (drill: Drill) => void): void {
  const dialog = document.querySelector<HTMLDialogElement>("#screen-gym")!;
  dialog.onclick = (event) => {
    const button = event.target instanceof Element && event.target.closest("button");
    if (!button) return;
    dialog.close();
    if (button.dataset.drill) start(new Drill(button.dataset.drill));
  };
  dialog.showModal();
  dialog.scrollTop = 0;
}
