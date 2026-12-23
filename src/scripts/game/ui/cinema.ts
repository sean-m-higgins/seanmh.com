// All times stay in simulation steps until we print them. Selecting either
// boundary marks the current playhead, so a trim can be made frame by frame.
import type { ReplayShot } from "../render/framing";
import { T } from "../sim/tuning";
import { canRecord, canShare, download, nameClip, share } from "./clip";
import { currentDevice } from "./device";
import { $, Text } from "./dom";
import type { Command } from "./input";
import { REDUCED } from "./motion";

interface Controls {
  open(): number;
  close(): void;
  seek(step: number): void;
  play(playing: boolean): void;
  angle(angle: ReplayShot): void;
  exportClip(from: number, to: number): Promise<File | null>;
}

function time(step: number): string {
  const hundredths = Math.round(step * T.DT * 100);
  const seconds = ((hundredths % 6000) / 100).toFixed(2).padStart(5, "0");
  return Math.floor(hundredths / 6000) + ":" + seconds;
}

export function createCinema(actions: Controls) {
  const dialog = $<HTMLDialogElement>("cinema");
  const angle = $<HTMLSelectElement>("cinema-angle");
  const timeline = $<HTMLInputElement>("cinema-time");
  const play = $<HTMLButtonElement>("cinema-play");
  const start = $<HTMLButtonElement>("cinema-start");
  const end = $<HTMLButtonElement>("cinema-end");
  const save = $<HTMLButtonElement>("cinema-export");
  const status = $("cinema-status");
  const elapsed = new Text($("cinema-elapsed"));
  let from = 0;
  let to = 0;
  let duration = 0;
  let playing = false;
  let displayed = -1;
  let visit = 0;
  let ready: File | null = null;

  function frame(step: number, moving: boolean): void {
    if (moving !== playing) {
      playing = moving;
      play.textContent = playing ? "Pause" : "Play";
    }
    if (step === displayed) return;
    displayed = step;
    if (timeline.valueAsNumber !== step) timeline.valueAsNumber = step;
    const stamp = time(step);
    timeline.setAttribute("aria-valuetext", stamp);
    elapsed.set(stamp);
  }

  function trim(): void {
    ready = null;
    save.textContent = "Save clip";
    status.textContent = "";
    start.querySelector("span")!.textContent = time(from);
    end.querySelector("span")!.textContent = time(to);
    dialog.style.setProperty("--from", (100 * from) / duration + "%");
    dialog.style.setProperty("--to", (100 * to) / duration + "%");
  }

  function lock(recording: boolean): void {
    for (const control of [angle, timeline, play, start, end, save]) control.disabled = recording;
    save.ariaBusy = recording ? "true" : null;
  }

  function close(): void {
    if (!dialog.open) return;
    visit++;
    ready = null;
    dialog.close();
    actions.close();
  }

  $("over-cinema").addEventListener("click", () => {
    const length = actions.open();
    if (!length) return;
    from = 0;
    duration = to = length;
    timeline.max = String(length);
    angle.value = "chase";
    $("cinema-duration").textContent = time(length);
    $("cinema-trim").hidden = !canRecord();
    lock(false);
    trim();
    frame(0, !REDUCED);
    dialog.showModal();
  });
  $("cinema-close").addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  // Leave range and select keys to the browser, even when they are game controls.
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  play.addEventListener("click", () => {
    actions.play(!playing);
    frame(timeline.valueAsNumber, !playing);
  });
  timeline.addEventListener("input", () => {
    actions.play(false);
    actions.seek(timeline.valueAsNumber);
    frame(timeline.valueAsNumber, false);
  });
  angle.addEventListener("change", () => {
    actions.angle(angle.value as ReplayShot);
    trim();
  });
  start.addEventListener("click", () => {
    const step = timeline.valueAsNumber;
    if (step >= to) {
      status.textContent = "Choose a start before the end of the clip.";
      return;
    }
    from = step;
    trim();
  });
  end.addEventListener("click", () => {
    const step = timeline.valueAsNumber;
    if (step <= from) {
      status.textContent = "Choose an end after the start of the clip.";
      return;
    }
    to = step;
    trim();
  });

  save.addEventListener("click", async () => {
    if (ready) {
      const file = ready;
      if (!(await share(file))) download(file);
      return;
    }
    const current = visit;
    lock(true);
    status.textContent = "Recording the selection…";
    const file = await actions.exportClip(from, to).catch(() => null);
    if (current !== visit) return;
    lock(false);
    save.focus({ preventScroll: true });
    if (!file) {
      status.textContent = "Recording interrupted. Try again.";
      return;
    }
    const named = nameClip(file, "run-" + angle.value);
    if (currentDevice() === "touch" && canShare(named)) {
      ready = named;
      save.textContent = "Share clip";
      status.textContent = "Your clip is ready.";
    } else {
      download(named);
      status.textContent = "Saved as " + named.name;
    }
  });

  return {
    get active() { return dialog.open; },
    // The controller can always leave the dialog, even during an export.
    command(command: Command) {
      if (command === "pause") close();
      else if (command === "confirm") play.click();
      else if (!angle.disabled && (command === "prev" || command === "next")) {
        const count = angle.options.length;
        angle.selectedIndex = (angle.selectedIndex + (command === "next" ? 1 : -1) + count) % count;
        angle.dispatchEvent(new Event("change"));
      }
    },
    frame,
    close,
  };
}
