import type { CombatEvent, GameState } from "./combat.ts";
import type { FightScene } from "./render/world.ts";
import { T } from "./tuning.ts";

interface Frame {
  state: GameState;
  events: CombatEvent[];
}

/** Keep one exchange and the highlight, never a whole bout or a screenful of pixels. */
export class Replay {
  private exchange: Frame[] = [];
  private highlight: Frame[] = [];
  private counter = 0;
  private rank = 0;
  private best = 0;
  private cursor = 0;
  private elapsed = 0;
  label = "Final bell";

  /** One picture per combat step. The selected exchange keeps growing through the follow-through. */
  record(state: GameState, events: CombatEvent[]): void {
    if (events.some(event => event.type === "attack")) {
      this.exchange = [];
      this.counter = 0;
    }
    // Leave out the wait for the results and the referee's count after a fall.
    if (this.exchange.length >= 5 / T.DT || (state.phase === "over" && !events.length)) return;
    if (state.phase === "knockdown" && T.KNOCKDOWN_SECONDS - state.phaseTime > 1) return;
    this.exchange.push({ state: { ...state, combo: [...state.combo], queue: [...state.queue] }, events });
    for (const event of events) {
      // Prefer the latest knockdown, then the highest-scoring combination,
      // then a lone counter. A scoreless player can study the last hit.
      if (event.type === "knockdown") this.pick(4, 0, "Knockdown");
      if (event.type === "follow-up") this.pick(3, this.counter + event.total, event.name ?? "Combo");
      if (event.type === "counter") {
        this.counter = event.points;
        this.pick(2, event.points, "Counter");
      }
      if (event.type === "hit") this.pick(1, 0, "Last hit");
    }
  }

  private pick(rank: number, points: number, label: string): void {
    if (rank < this.rank || (rank === this.rank && points < this.best)) return;
    this.rank = rank;
    this.best = points;
    this.label = label;
    this.highlight = this.exchange;
  }

  start(): void {
    this.cursor = 0;
    this.elapsed = 0;
  }

  /** Half speed, with all the original contact events even on a slow display. */
  advance(delta: number, scene: Pick<FightScene, "update" | "handle">): GameState | null {
    const frames = this.highlight.length ? this.highlight : this.exchange;
    this.elapsed += delta / 2;
    if (!frames.length || this.elapsed >= frames.length * T.DT + 0.35) return null;
    while (this.cursor < frames.length && this.cursor * T.DT <= this.elapsed) {
      const { state, events } = frames[this.cursor++];
      if (this.cursor === 1) scene.update(0, 0, state);
      for (const event of events) scene.handle(event, state);
      scene.update(T.DT, T.DT, state);
    }
    const last = frames[this.cursor - 1].state;
    const tail = Math.min(delta / 2, this.elapsed - frames.length * T.DT);
    if (tail > 0) scene.update(tail, tail, last);
    return last;
  }
}
