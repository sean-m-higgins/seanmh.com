// A door is drawn once as shapes, painted back to front, and written out as
// several SVG layers: enamel colour, raised brass, engraving. The renderer in
// scripts/render-doors.mjs turns the layers into relief and lights them.
export const C = {
  ice: "#e6f5f3", mist: "#b9e3e3", aqua: "#85ced1", lagoon: "#4fa9b1",
  lake: "#23727e", deep: "#0f4752", night: "#0a2c36", cream: "#f6ecd8", star: "#d8343f",
};

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (v) => Math.round(v * 100) / 100;
export const poly = (pts, close = true) => "M" + pts.map((p) => `${n(p[0])},${n(p[1])}`).join("L") + (close ? "Z" : "");
export const mirror = (pts) => [...pts, ...pts.slice().reverse().map(([x, y]) => [-x, y])];
export const rect = (x, y, w, h) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
export const circle = (x, y, r) => `M${n(x - r)},${n(y)}a${n(r)},${n(r)} 0 1 0 ${n(2 * r)},0a${n(r)},${n(r)} 0 1 0 ${n(-2 * r)},0Z`;
export const arc = (x, y, r, a0, a1, steps = 48) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / steps;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
export const at = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];
export const wedge = (x, y, r0, r1, a0, a1) => poly([...arc(x, y, r0, a0, a1, 12), ...arc(x, y, r1, a1, a0, 12)]);

export class Scene {
  color = [];
  step = []; // how far the ground is beaten out: grey 0-255 is 0-14 units
  level = 0;
  wire = []; // thin rounded cloisons
  plate = []; // broad bevelled metal
  cut = []; // engraving, in metal or in the ground under the enamel
  defs = [];
  ids = 0;

  #rise(d, rule = "nonzero", v = this.level) {
    this.step.push(`<path d="${d}" fill="rgb(${v},${v},${v})" fill-rule="${rule}"/>`);
  }
  /** A colour, or a shaded one: [top, bottom, y0, y1] or { r: [[stop, colour]...], c, R }. */
  paint(c) {
    if (typeof c === "string") return c;
    const id = `g${this.ids++}`;
    this.defs.push(Array.isArray(c)
      ? `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${c[2]}" y2="${c[3]}"><stop stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`
      : `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${c.c[0]}" cy="${c.c[1]}" r="${c.R}">${c.r.map(([o, k]) => `<stop offset="${o}" stop-color="${k}"/>`).join("")}</radialGradient>`);
    return `url(#${id})`;
  }
  /** Colour only: a shade inside a cell, or gold foil under the glass. */
  tint(d, color) {
    this.color.push(`<path d="${d}" fill="${this.paint(color)}"/>`);
  }
  #all(fn) {
    for (const k of ["wire", "plate", "cut"]) this[k].push(fn(k));
  }
  /** Enamel cell. Hides whatever is behind it, then draws its own edge. */
  cell(d, color, { w = 1.8, cut } = {}) {
    this.tint(d, color);
    this.#rise(d);
    this.#all((k) => `<path d="${d}" fill="${k === "cut" ? "#808080" : "#000"}"/>`);
    if (cut) this.engrave(cut, { clip: d, ...cut.opt });
    if (w) this.line(d, w);
  }
  line(d, w = 1.8, { cap = "round" } = {}) {
    this.wire.push(`<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linejoin="miter" stroke-linecap="${cap}"/>`);
  }
  /** Solid shape at wire height: tapering stems, pips. */
  solid(d) {
    this.wire.push(`<path d="${d}" fill="#fff"/>`);
  }
  /** Raised plate with a chiselled bevel. */
  metal(d, { rule = "nonzero" } = {}) {
    this.#rise(d, rule);
    this.wire.push(`<path d="${d}" fill="#000" fill-rule="${rule}"/>`);
    this.cut.push(`<path d="${d}" fill="#808080" fill-rule="${rule}"/>`);
    this.plate.push(`<path d="${d}" fill="#fff" fill-rule="${rule}"/>`);
  }
  /** Stone at a level. The magenta is a key: the renderer lays marble there. */
  stone(d, level) {
    this.color.push(`<path d="${d}" fill="#ff00ff"/>`);
    this.level = level;
    this.#rise(d);
    this.#all((k) => `<path d="${d}" fill="${k === "cut" ? "#808080" : "#000"}"/>`);
  }
  engrave({ d, w = 0.8 }, { clip, tone = 0 } = {}) {
    const g = tone > 0 ? "#fff" : "#000";
    let c = "";
    if (clip) {
      const id = `c${this.ids++}`;
      this.defs.push(`<clipPath id="${id}"><path d="${clip}"/></clipPath>`);
      c = ` clip-path="url(#${id})"`;
    }
    this.cut.push(`<path d="${d}"${c} fill="none" stroke="${g}" stroke-width="${w}"/>`);
  }
  svg(layer, [x, y, w, h], pxW, bg) {
    const body = this[layer].join("");
    const fill = bg ?? (layer === "cut" ? "#808080" : "#000");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxW}" height="${Math.round((pxW * h) / w)}" viewBox="${x} ${y} ${w} ${h}"><defs>${this.defs.join("")}</defs><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>${body}</svg>`;
  }
  /** Flat preview for sketches. */
  flat([x, y, w, h], pxW, bg) {
    const br = (k) => this[k].map((s) => s).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxW}" viewBox="${x} ${y} ${w} ${h}"><defs>${this.defs.join("")}</defs><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}"/>${this.color.join("")}<mask id="mw"><rect x="${x}" y="${y}" width="${w}" height="${h}"/>${br("wire")}</mask><mask id="mp"><rect x="${x}" y="${y}" width="${w}" height="${h}"/>${br("plate")}</mask><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#c99a4b" mask="url(#mw)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#dcb469" mask="url(#mp)"/></svg>`;
  }
}
