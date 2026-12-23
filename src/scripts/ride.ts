// The car. The page scrolls as any page does; this opens the doors, turns the
// needles, takes the car to a floor when asked, and levels it at the end.

import { floorName } from "../lib/doors/dial.mjs";

/** Slow to start, long to settle: --ride, a little gentler, as a function of time. */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, t: number) => ((1 - 3 * b + 3 * a) * t + 3 * b - 6 * a) * t * t + 3 * a * t;
  return (x: number) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (at(x1, x2, m) < x) lo = m; else hi = m; }
    return at(y1, y2, (lo + hi) / 2);
  };
}
const go = bezier(0.55, 0.02, 0.15, 1);
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => v * v * v * (v * (6 * v - 15) + 10);
const still = matchMedia("(prefers-reduced-motion: reduce)");

interface Stop { el: HTMLElement; floor: number; y: number; start: number }

export function ride() {
  const root = document.documentElement;
  const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
  const doors = $(".doorway"), header = $(".compact"), wall = $(".doors"), arrival = $(".arrival"), level = $(".level"), footer = $("footer");
  const leaves = document.querySelectorAll<HTMLElement>(".leaf"), light = $(".light");
  const dials = [...document.querySelectorAll<HTMLElement>(".dial.large, .dial.compact")];
  const counter = $("[data-dial-current]");
  const sections = [...document.querySelectorAll<HTMLElement>("[data-floor]")];
  const top = sections[0], count = sections.length;
  const riding = () => root.dataset.ride !== undefined;

  let stops: Stop[] = [], travel = 0, near = 1, drop = 0, current = 0;

  function measure() {
    const y = scrollY, vh = innerHeight;
    travel = arrival.offsetHeight - level.offsetHeight;
    stops = sections.map((el) => {
      const floor = +el.dataset.floor!, r = el.getBoundingClientRect();
      if (el === footer) return { el, floor, start: r.top + y, y: Math.round(r.top + y + (riding() ? vh : 0)) };
      const start = el === top ? arrival.getBoundingClientRect().top + y + travel : r.top + y;
      // a low window: down until the plate shows, as long as the top of the picture stays clear of the header
      const pane = el.querySelector<HTMLElement>(".pane")!, low = bottom(el) + 8 - vh, short = Math.min(low, pane.offsetTop - header.offsetHeight - 4);
      // the first floor is not centred in a high one: it stands still at the top of the window
      return { el, floor, start, y: Math.round(start + (el.offsetHeight > vh ? Math.max(0, short) : el === top ? 0 : (el.offsetHeight - vh) / 2)) };
    });
    if (!riding()) return;
    // how far to step forward until the wall round the doors is out of sight, and where the car stops short of the floor
    const w = wall.offsetWidth, h = wall.offsetHeight, o = wall.querySelector<HTMLElement>(".opening")!;
    const [l, t, b] = [o.offsetLeft, o.offsetTop, o.offsetTop + o.offsetHeight], cy = middle(t, b);
    near = 1.02 * Math.max(w / 2 / (w / 2 - l), cy / (cy - t), (h - cy) / (b - cy));
    wall.style.transformOrigin = `50% ${cy}px`;
    const pane = top.querySelector<HTMLElement>(".pane")!, room = b - t - pane.offsetHeight;
    drop = Math.max(0, t + Math.min(room * 0.3, vh * 0.06) - pane.offsetTop * 0.95);
  }
  /** Where the plate of a floor ends, whatever the doors are doing to it. */
  const bottom = (el: HTMLElement) => { const plate = el.querySelector<HTMLElement>(".plate")!; return plate.offsetTop + plate.offsetHeight; };
  const middle = (t: number, b: number) => t + (b - t) * 0.55;

  // What is shown runs a little behind the scroll: doors and needle have weight.
  const shown = { p: 0, floor: count, light: 0.2 }, aim = { ...shown };
  let last = 0, frame = 0;

  function read() {
    const y = scrollY;
    aim.p = travel ? clamp(y / travel) : 1;
    let f = stops[0].floor;
    for (let i = 1; i < stops.length; i++) if (y > stops[i - 1].y) f = stops[i - 1].floor - clamp((y - stops[i - 1].y) / (stops[i].y - stops[i - 1].y));
    aim.floor = f;
    const now = Math.round(f);
    if (now !== current) {
      current = now;
      counter.textContent = floorName(now, count);
      for (const d of dials) d.querySelectorAll("li a").forEach((a, i) => (i + 1 === now ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    }
    if (!frame) (last = performance.now()), (frame = requestAnimationFrame(tick));
  }

  function draw() {
    for (const d of dials) d.style.setProperty("--dial-angle", (-90 + ((shown.floor - 0.5) * 180) / count).toFixed(2));
    if (!riding()) return;
    const p = shown.p, inside = p > 0.999, on = smooth(clamp((p - 0.26) / 0.74));
    root.toggleAttribute("data-inside", p > 0.8);
    doors.style.visibility = inside ? "hidden" : "visible";
    level.style.transform = inside ? "" : `translateY(${(drop * (1 - on)).toFixed(2)}px) scale(${(0.95 + 0.05 * on).toFixed(5)})`;
    if (inside) return;
    const open = smooth(clamp(p / 0.66));
    for (const l of leaves) l.style.setProperty("--open", open.toFixed(4));
    light.style.setProperty("--light", (shown.light + open * 0.4).toFixed(4));
    light.style.opacity = (1 - open).toFixed(3); // it lies on the metal, not on the picture
    wall.style.transform = on ? `scale(${(1 + (near - 1) * on).toFixed(5)})` : "";
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let moving = false;
    for (const [k, slow, fine] of [["p", 0.085, 0.0004], ["floor", 0.11, 0.001], ["light", 0.45, 0.001]] as const) {
      const gap = aim[k] - shown[k];
      shown[k] = Math.abs(gap) < fine ? aim[k] : shown[k] + gap * (1 - Math.exp(-dt / slow));
      moving ||= shown[k] !== aim[k];
    }
    draw();
    frame = moving ? requestAnimationFrame(tick) : 0;
  }
  /** Where things are, at once. */
  function settle() {
    measure(), read(), Object.assign(shown, aim), draw();
  }

  // ---- going to a floor
  let trip = 0;
  const stop = () => { cancelAnimationFrame(trip), (trip = 0); };
  function rideTo(y: number, ms?: number) {
    stop();
    const from = scrollY, way = y - from;
    if (!riding() || Math.abs(way) < 2) return scrollTo(0, y);
    const time = ms ?? clamp(1100 + (Math.abs(way) / innerHeight) * 420, 1400, 3800), begin = performance.now();
    const step = (now: number) => {
      const t = clamp((now - begin) / time);
      scrollTo(0, from + way * go(t));
      trip = t < 1 ? requestAnimationFrame(step) : 0;
    };
    trip = requestAnimationFrame(step);
  }
  const find = (hash: string) => stops.find((s) => hash.length > 1 && s.el.id === decodeURIComponent(hash.slice(1)));
  const fetchAll = () => document.querySelectorAll<HTMLImageElement>("main img[loading=lazy]").forEach((i) => (i.loading = "eager"));

  addEventListener("click", (e) => {
    const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
    const to = link && find(link.hash);
    if (!to || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    fetchAll();
    if (link.hash !== location.hash) history.pushState(null, "", link.hash);
    rideTo(to.y);
    (to.el.querySelector<HTMLElement>("h2") ?? to.el).focus({ preventScroll: true });
  });
  const jump = () => { const to = find(location.hash); if (to) stop(), scrollTo(0, to.y), settle(); };
  addEventListener("hashchange", jump);
  addEventListener("popstate", jump);

  // Tabbing to something on a floor takes the car there: nothing gets the focus behind the doors or under the header.
  addEventListener("focusin", (e) => {
    const el = e.target as HTMLElement, at = stops.find((s) => s.el.contains(el));
    if (at && el.matches("a:focus-visible, button:focus-visible") && Math.abs(scrollY - at.y) > innerHeight * 0.3 && !(at.el === footer && scrollY > at.y)) {
      // in a low window the plate may lie below the picture: then a little further, until the link shows
      rideTo(at.el === footer ? at.y : Math.max(at.y, at.start + bottom(at.el) + 8 - innerHeight));
    }
  });

  // ---- levelling: coming to rest just short of a floor, the car goes the last bit itself; never back
  let way = 0, before = scrollY, rest = 0, touching = false;
  function levelOff() {
    if (trip || touching || !riding() || document.querySelector("dialog[open]")) return;
    const y = scrollY;
    for (const s of stops) {
      const gap = s.y - y, reach = innerHeight * (s === stops[0] && way > 0 ? 0.6 : 0.13);
      if (gap * way > 0 && Math.abs(gap) > 1 && Math.abs(gap) < reach && s.el !== footer) return rideTo(s.y, 650 + Math.abs(gap) * 1.6);
    }
    if (way < 0 && y > 0 && y < travel * 0.3) rideTo(0, 900);
  }
  addEventListener("scroll", () => {
    const y = scrollY;
    if (y !== before) (way = Math.sign(y - before)), (before = y);
    read();
    clearTimeout(rest);
    if (!trip) rest = window.setTimeout(levelOff, 170);
  }, { passive: true });
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(type, (e) => { if (!(e instanceof KeyboardEvent) || /^(Arrow|Page|Home|End| )/.test(e.key)) stop(); }, { passive: true });
  addEventListener("touchstart", () => (touching = true), { passive: true });
  for (const type of ["touchend", "touchcancel"]) addEventListener(type, () => { (touching = false), clearTimeout(rest), (rest = window.setTimeout(levelOff, 260)); }, { passive: true });

  // the lamp's reflection follows the pointer over the metal
  doors.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    aim.light = 0.06 + 0.5 * (e.clientX / innerWidth);
    read();
  }, { passive: true });

  // ---- keeping the place
  let width = innerWidth;
  addEventListener("resize", () => {
    // the same floor stays in view when the window changes shape; not when a phone's toolbar comes and goes
    const at = shown.floor, p = shown.p;
    measure();
    if (innerWidth !== width) {
      stop(), (width = innerWidth);
      const i = clamp(Math.floor(count - at), 0, count - 2);
      if (scrollY < stops.at(-1)!.y) scrollTo(0, p < 0.999 ? p * travel : stops[i].y + (stops[i].floor - at) * (stops[i + 1].y - stops[i].y));
      before = scrollY, way = 0;
    }
    read();
  });
  addEventListener("pagehide", () => { try { sessionStorage.setItem("ride-y", String(scrollY)); } catch {} });
  still.addEventListener("change", () => {
    stop();
    root.toggleAttribute("data-ride", !still.matches);
    for (const el of [doors, wall, level]) el.removeAttribute("style");
    for (const l of leaves) l.style.removeProperty("--open");
    settle();
  });

  settle();
  const again = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type !== "navigate";
  if (!again) jump();
  addEventListener("load", () => { measure(); if (!again) jump(); else settle(); }, { once: true });
  return { rideTo, stops: () => stops };
}
