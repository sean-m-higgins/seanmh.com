// The end of a run: what it scored, what decided it, and what to do next.

import { formatScore } from "../sim/scoring";
import { canRecord, canShare, download, nameClip, share } from "./clip";
import { currentDevice } from "./device";
import { $ } from "./dom";
import { Leaderboard } from "./leaderboard";

export interface Results {
  score: number;
  best: number;
  prevBest: number;
  isNewBest: boolean;
  landings: number;
  bails: number;
  bestTrick: number;
  topChain: number;
  seconds: number;
}

export function bestLine(r: Results): string {
  if (r.score === 0) return r.best > 0 ? `Your best is ${formatScore(r.best)}` : "";
  if (r.isNewBest) {
    return r.prevBest > 0 ? `New personal best, up ${formatScore(r.score - r.prevBest)}` : "Your first score, and the one to beat";
  }
  if (r.score === r.best) return "Dead level with your best";
  return `${formatScore(r.best - r.score)} short of your best, ${formatScore(r.best)}`;
}

/** One true thing about the run, the most useful one first. */
export function verdict(r: Results): string {
  if (r.landings === 0) return "Nothing landed. Get the board onto the marks before you touch down.";
  if (r.bails > r.landings) return "More falls than landings. Spin a little less and stay on your feet.";
  if (r.bails === 0 && r.topChain >= 5) return `Not one bail. The chain made it to ×${r.topChain}.`;
  if (r.bails > 0) {
    return r.bails === 1 ? "One bail, and it took the chain back to ×1." : `${r.bails} bails, each one back to ×1.`;
  }
  if (r.topChain === 1) return "On your feet, but never clean. Square landings are what build the chain.";
  return `The chain reached ×${r.topChain}. Every clean landing adds one more.`;
}

const CLIP_LABEL = "Save clip";

export class ResultsScreen {
  private readonly leaderboard = new Leaderboard();
  private readonly clip = $<HTMLButtonElement>("over-clip");
  private readonly clipLabel = $("over-clip-label");
  private readonly clipStatus = $("over-clip-status");
  private visit = 0;
  private recording = false;
  private ready: File | null = null;
  private trick = "";

  constructor(private readonly record: () => Promise<File | null>) {
    this.clip.addEventListener("click", () => void this.onClip());
  }

  open(r: Results, bestTrickName: string): void {
    this.visit++;
    this.trick = bestTrickName;
    this.ready = null;
    this.setRecording(false);
    this.clipLabel.textContent = CLIP_LABEL;
    this.clipStatus.textContent = "";
    // No landed trick, no replay to record
    this.clip.hidden = r.bestTrick === 0 || !canRecord();

    $("over-score").textContent = formatScore(r.score);
    const best = $("over-best");
    best.textContent = bestLine(r);
    best.toggleAttribute("data-new", r.isNewBest);
    $("over-verdict").textContent = verdict(r);
    $("over-landings").textContent = String(r.landings);
    $("over-bails").textContent = String(r.bails);
    $("over-chain").textContent = `×${r.topChain}`;
    $("over-trick").textContent = r.bestTrick > 0 ? formatScore(r.bestTrick) : "None";
    $("over-trick-name").textContent = bestTrickName;
    void this.leaderboard.open(r.score, { dur: r.seconds, landings: r.landings });
  }

  close(): void {
    this.visit++;
    this.leaderboard.close();
  }

  private async onClip(): Promise<void> {
    if (this.recording) return;
    if (this.ready) return this.send(this.ready);

    const { visit } = this;
    this.setRecording(true);
    this.clipLabel.textContent = "Recording";
    this.clipStatus.textContent = "Filming the replay once through.";
    const file = await this.record().catch(() => null);
    if (visit !== this.visit) return;
    this.setRecording(false);
    this.clipLabel.textContent = CLIP_LABEL;
    if (!file) {
      this.clipStatus.textContent = "The recording didn’t finish, so nothing was saved. You can try again.";
      return;
    }

    const named = nameClip(file, this.trick);
    // The share sheet only opens straight from a tap, and the last one was a whole replay ago
    if (currentDevice() === "touch" && canShare(named)) {
      this.ready = named;
      this.clipLabel.textContent = "Share clip";
      this.clipStatus.textContent = "Your clip is ready.";
    } else {
      this.save(named);
    }
  }

  private async send(file: File): Promise<void> {
    if (!(await share(file))) this.save(file);
  }

  private save(file: File): void {
    download(file);
    this.clipStatus.textContent = `Saved as ${file.name}`;
  }

  private setRecording(on: boolean): void {
    this.recording = on;
    $<HTMLButtonElement>("over-cinema").disabled = on;
    this.clip.ariaBusy = on ? "true" : null;
  }
}
