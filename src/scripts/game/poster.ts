import type { GameState } from "./combat.ts";
import { formatScore } from "./hud.ts";
import type { FightScene } from "./render/world.ts";
import { opponentAt } from "./roster.ts";
import { setLine } from "./wood-type.ts";

const WIDTH = 1200;
const HEIGHT = 1600;
const MARGIN = 60;
const MEASURE = WIDTH - 2 * MARGIN;
/** Space between lines of type, and between type and the picture. */
const LEAD = 26;
const PICTURE_HEIGHT = 650;
/** Two lines of the card side by side, cut to the same length and so the same height. */
const HALF = (MEASURE - 36) / 2;
const HALF_EMS = 3.08;
/** The score shares its row with the record, set to the same height. */
const SCORE_WIDTH = 650;
const RECORD_WIDTH = MEASURE - SCORE_WIDTH - 40;
const RECORD_LEAD = 18;

const CAP_HEIGHT = 0.735;
const FACE = '"League Gothic Variable", Impact, sans-serif';
const STOCK = "#17130f";
const CREAM = "#f2e8d5";
const CREAM_THIN = "#c9bca6";
const RED = "#d33e2d";
const GOLD = "#ffd166";

/** The bout in three lines. The middle one is about perfect timing, so it may be gold. */
export function recordFor(state: Pick<GameState, "counters" | "perfects" | "opponent">): string[] {
  return [
    `${state.counters} ${state.counters === 1 ? "COUNTER" : "COUNTERS"}`,
    `${state.perfects} PERFECT`,
    `${state.opponent} PUT DOWN`,
  ];
}

export function posterName(state: Pick<GameState, "score" | "opponent">): string {
  const foe = opponentAt(state.opponent).name.toLowerCase().replaceAll(" ", "-");
  return `counter-you-v-${foe}-${Math.round(state.score)}.png`;
}

/**
 * Prints one justified line with its caps hanging from `top`, and returns its
 * height. A canvas only takes the named widths, so the nearest one is used and
 * nudged the last few percent to fill the measure.
 */
function printLine(
  context: CanvasRenderingContext2D,
  text: string,
  box: { x: number; top: number; width: number; height?: number },
  em: number,
): number {
  const line = setLine(text, em);
  const size = Math.min(box.width / line.em, (box.height ?? Infinity) / CAP_HEIGHT);
  const stretch = line.width < 81 ? "condensed" : line.width < 94 ? "semi-condensed" : "normal";
  context.font = `${stretch} ${size}px ${FACE}`;
  const squeeze = Math.min(box.width, size * line.em) / context.measureText(text).width;
  const height = size * CAP_HEIGHT;
  context.save();
  context.translate(box.x, box.top + height);
  context.scale(squeeze, 1);
  context.fillText(text, 0, 0);
  context.restore();
  return height;
}

/** Bald spots in the ink, cut out of the type only. */
function wear(context: CanvasRenderingContext2D): void {
  context.save();
  context.globalCompositeOperation = "destination-out";
  for (let spot = 0; spot < 9000; spot++) {
    const size = 0.6 + Math.random() ** 3 * 3;
    context.fillRect(Math.random() * WIDTH, Math.random() * HEIGHT, size, size * (0.5 + Math.random()));
  }
  context.restore();
}

/** All the type on one transparent sheet, and where it left room for the picture. */
function printType(state: GameState, date: string): { sheet: HTMLCanvasElement; pictureTop: number } | null {
  const sheet = document.createElement("canvas");
  sheet.width = WIDTH;
  sheet.height = HEIGHT;
  const context = sheet.getContext("2d");
  if (!context) return null;
  context.fontKerning = "none";

  let top = MARGIN;
  context.fillStyle = CREAM;
  top += printLine(context, "COUNTER", { x: MARGIN, top, width: MEASURE }, 2.495) + LEAD;
  printLine(context, opponentAt(state.opponent).name.toUpperCase(), { x: WIDTH - MARGIN - HALF, top, width: HALF }, HALF_EMS);
  context.fillStyle = RED;
  top += printLine(context, "YOU VERSUS", { x: MARGIN, top, width: HALF }, HALF_EMS) + LEAD;
  context.fillStyle = CREAM;
  const pictureTop = top;
  top += PICTURE_HEIGHT + LEAD;

  // Room under the score for the tail of its comma, then the small print.
  const foot = HEIGHT - MARGIN - 72;
  const height = foot - top;
  printLine(context, formatScore(state.score), { x: MARGIN, top, width: SCORE_WIDTH, height }, 1.9);
  const lines = recordFor(state);
  const each = (height - RECORD_LEAD * (lines.length - 1)) / lines.length;
  lines.forEach((text, index) => {
    context.fillStyle = index === 1 && state.perfects > 0 ? GOLD : CREAM;
    printLine(
      context,
      text,
      { x: WIDTH - MARGIN - RECORD_WIDTH, top: top + index * (each + RECORD_LEAD), width: RECORD_WIDTH, height: each },
      (RECORD_WIDTH / each) * CAP_HEIGHT,
    );
  });
  wear(context);

  context.fillStyle = CREAM_THIN;
  context.font = '500 22px "JetBrains Mono Variable", monospace';
  context.fillText("seanmh.com/?v=e-2d-game", MARGIN, HEIGHT - MARGIN);
  context.textAlign = "right";
  context.fillText(date, WIDTH - MARGIN, HEIGHT - MARGIN);
  return { sheet, pictureTop };
}

async function printPoster(scene: FightScene, state: GameState): Promise<Blob | null> {
  await Promise.all([
    document.fonts.load(`100px ${FACE}`),
    document.fonts.load('500 22px "JetBrains Mono Variable"'),
  ]);
  const poster = document.createElement("canvas");
  poster.width = WIDTH;
  poster.height = HEIGHT;
  const context = poster.getContext("2d");
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const type = printType(state, date);
  const picture = scene.portrait(WIDTH, PICTURE_HEIGHT, state);
  if (!context || !type || !picture) return null;
  context.fillStyle = STOCK;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.drawImage(picture, 0, type.pictureTop);
  context.drawImage(type.sheet, 0, 0);
  return new Promise((resolve) => poster.toBlob(resolve, "image/png"));
}

function save(file: File): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** Prints `bout` and hands it over, saying how that went under the button. */
export async function pullPoster(scene: FightScene, bout: GameState, button: HTMLElement, status: HTMLElement): Promise<void> {
  if (button.getAttribute("aria-busy")) return;
  // A phone's share sheet can post it or save it; a desktop wants the file.
  const sheetFirst = window.matchMedia("(pointer: coarse)").matches;
  button.setAttribute("aria-busy", "true");
  status.textContent = "Pulling a print.";
  try {
    const blob = await printPoster(scene, bout);
    if (!blob) throw new Error("no canvas for the poster");
    const file = new File([blob], posterName(bout), { type: "image/png" });
    if (sheetFirst && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "Counter" });
      status.textContent = "";
    } else {
      save(file);
      status.textContent = `Saved as ${file.name}`;
    }
  } catch (error) {
    const closed = error instanceof DOMException && error.name === "AbortError";
    status.textContent = closed ? "" : "The press jammed. Try once more.";
  } finally {
    button.removeAttribute("aria-busy");
  }
}
