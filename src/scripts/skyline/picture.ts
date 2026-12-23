// The pictures the skyline is made of and the numbers that belong to them, as scripts/pack-skyline.mjs leaves them.
import desktopData from "../../assets/skyline/stage/desktop.json?url&no-inline";
import phoneData from "../../assets/skyline/stage/phone.json?url&no-inline";

export type View = "desktop" | "phone";
export type Point = [number, number];
export interface Layer { name: string; x: number; y: number; w: number; h: number }
/** Metres along, which place, then the matrix that moves the picture of that place there. */
type Step = [number, number, number, number, number, number, number, number];
export interface Way { first: number; kinds: number; path: Step[] }
export interface Sheet { sheet: Point; pictures: number[][]; ways: Record<string, Way> }
/** One of the band: pieces are [limb, pose, x, y, w, h, x and y on the sheet], back to front; limbs has the joints. */
interface Puppet { foot: Point; metre: number; tint: string; limbs: Record<string, Point>; pieces: [string, number, ...number[]][] }
interface Truss { z: number; s: number; ink: string; iron: string; shine?: string }
export interface Data {
  size: Point;
  horizon: number;
  river: Point[];
  track: { from: Point; to: Point; carPx: number };
  fountain: { arc: Point[]; scale: number };
  jets: Point[][];
  layers: Layer[];
  train2: Sheet & { cars: number; spacing: number; still: number };
  traffic: Sheet;
  /** where the middle of each boat lies on the water */
  at: Record<string, Point>;
  /** the sheet with the band and the cars on the drawbridge */
  sheet: Point;
  /** every lit window: a corner x, y and the way from it to the other three; [x, y, radius] of the market's bulbs; [x, y, units to the metre] of the street lamps */
  lights: number[][];
  bulbs: number[][];
  lamps: number[][];
  gulls: { at: Point; wing: number; lean: number; ink: string }[];
  /** deck: middle x, y, half its width and height */
  band: { deck: [number, number, number, number]; over: number[]; kit: number[]; players: Record<string, Puppet> };
  bridge: {
    lens: number[][]; hinge: number; deck: number; track: number; z: Point; near: Truss & { bars: number[][] }; far: Truss;
    slabs: [string, string, number][]; tie: string; rail: string; post: string; cars: number[][];
  };
  /** lens: rows that turn metres [along, up, away, 1] into x·z, y·z and z. */
  rowing: { lens: number[][]; metre: number; ink: string; shade: string };
}
/** Draws one layer at time t, in seconds. */
export type Act = (t: number) => void;
export interface Picture {
  view: View;
  data: Data;
  ctx: CanvasRenderingContext2D;
  /** canvas pixels to one unit of the drawing */
  k: number;
  images: Record<string, ImageBitmap>;
  /** 1 on the desktop picture; the phone picture is drawn smaller */
  scale: number;
  draw(name: string): void;
}

const urls = import.meta.glob<string>("../../assets/skyline/stage/*/*.avif", { query: "?url&no-inline", import: "default", eager: true });
const SIZES = { desktop: [1920, 2880, 3840], phone: [780, 1170, 1560] };

/** The smallest set that is sharp at this many screen pixels; up to 7% short cannot be seen. */
export const sizeFor = (view: View, pixels: number) => SIZES[view].find((s) => s >= pixels * 0.93) ?? SIZES[view].at(-1)!;

const get = async (url: string, signal: AbortSignal) => {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r;
};

export async function load(view: View, size: number, signal: AbortSignal) {
  const data: Data = await (await get(view === "desktop" ? desktopData : phoneData, signal)).json();
  const images: Record<string, ImageBitmap> = {};
  await Promise.all([...data.layers.map((l) => l.name), "cutouts", "train2", "traffic"].map(async (n) => {
    images[n] = await createImageBitmap(await (await get(urls[`../../assets/skyline/stage/${size}/${view}-${n}.avif`], signal)).blob());
  }));
  return { data, images };
}
