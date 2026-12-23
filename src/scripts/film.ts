// A piece that moves. It is drawn live over its still picture, only while it is in
// sight, and its light falls on the floor in front of it. Where the browser cannot
// draw it, an ordinary video plays instead.
import data from "../lib/film/one-prompt.json?url";
import small from "../assets/film/one-prompt.mp4?url";

const FPS = 24;
type Screen = HTMLCanvasElement | HTMLVideoElement;

export function hangFilm(section: HTMLElement, cinema: HTMLDialogElement) {
  const root = document.documentElement;
  const pane = section.querySelector<HTMLElement>(".pane")!, floor = section.querySelector<HTMLElement>(".mirror");
  const stage = cinema.querySelector<HTMLElement>(".stage")!;
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-film-pause]")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const frugal = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  let playing = !calm.matches && !frugal, seen = false, at = 0, shown = -1, last = 0, cap = 2560;
  let screen: Screen | undefined, draw: ((n: number) => void) | undefined, frames = 0, loading: Promise<void> | undefined;
  const shine = floor && Object.assign(document.createElement("canvas"), { width: 480, height: 270 });
  const pool = shine?.getContext("2d");

  const label = () => buttons.forEach((b) => { b.hidden = false; b.dataset.state = playing ? "playing" : "paused"; b.querySelector("span")!.textContent = playing ? "Pause" : "Play"; });
  // the question is typed once the doors stand open
  const ready = () => cinema.open || (seen && !document.hidden && (root.dataset.ride === undefined || scrollY > innerHeight * 0.8));

  function fit(canvas: HTMLCanvasElement) {
    const w = Math.round(Math.min(cap, canvas.clientWidth * devicePixelRatio));
    if (!w || w === canvas.width) return;
    canvas.width = w, canvas.height = Math.round((w * 9) / 16);
    if (shown >= 0) draw!(shown);
  }

  async function load() {
    const canvas = document.createElement("canvas");
    const [{ start }, paths] = await Promise.all([import("../lib/film/one-prompt.js"), fetch(data).then((r) => r.json())]);
    const film = await start(canvas, paths).catch(() => null);
    if (film) {
      pane.querySelector("img")!.after(canvas);
      draw = film.draw, frames = film.frames, screen = canvas;
      fit(canvas);
      // a slow machine gets a smaller picture, not a slower one
      const gl = film.gl, px = new Uint8Array(4);
      const cost = () => Math.max(...[262, 1950].map((n) => Math.min(...[0, 1, 2].map(() => { const t = performance.now(); film.draw(n); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; }))));
      while (cost() > 24 && canvas.width > 800) (cap = Math.max(800, Math.round(canvas.width * 0.75))), fit(canvas);
      new ResizeObserver(() => fit(canvas)).observe(canvas);
      canvas.addEventListener("webglcontextlost", () => { canvas.remove(), shine?.remove(), (screen = draw = undefined), buttons.forEach((b) => (b.hidden = true)); });
      film.draw(0);
    } else {
      const video = Object.assign(document.createElement("video"), { src: small, muted: true, loop: true, playsInline: true, preload: "auto" });
      pane.querySelector("img")!.after(video);
      screen = video;
    }
    screen.setAttribute("aria-hidden", "true");
    screen.animate({ opacity: [0, 1] }, { duration: 700, easing: "ease-out" });
    if (shine) floor!.append(shine);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(pane);
    label();
    requestAnimationFrame((t) => { last = t; tick(t); });
  }
  const begin = () => (loading ??= load().catch(() => { loading = undefined; }));

  function tick(now: number) {
    if (!screen) return;
    const go = playing && ready(), step = Math.min(now - last, 250);
    last = now;
    if (screen instanceof HTMLVideoElement) {
      if (go === screen.paused) go ? screen.play().catch(() => {}) : screen.pause();
      if (go) pool?.drawImage(screen, 0, 0, 480, 270);
    } else {
      if (go) at = (at + (step * FPS) / 1000) % frames;
      const n = Math.floor(at);
      if (n !== shown && (seen || cinema.open)) {
        draw!((shown = n));
        if (!cinema.open) pool?.drawImage(screen, 0, 0, 480, 270);
      }
    }
    requestAnimationFrame(tick);
  }

  const turn = async (on: boolean) => { playing = on; await begin(); label(); };
  buttons.forEach((b) => b.addEventListener("click", () => turn(!playing)));

  // ---- the whole screen
  const grow = (back: boolean) => {
    const a = pane.getBoundingClientRect(), b = stage.getBoundingClientRect();
    if (calm.matches || !b.width) return;
    const inWall = `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`;
    stage.style.transformOrigin = "0 0";
    return stage.animate({ transform: back ? ["none", inWall] : [inWall, "none"] }, { duration: back ? 420 : 620, easing: "cubic-bezier(0.5, 0.05, 0.1, 1)", fill: back ? "forwards" : "none" });
  };
  section.addEventListener("click", async (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>("a[data-film]");
    if (!link || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    await begin();
    if (!screen) return location.assign(link.href);
    if (cinema.open) return;
    at = 0;
    if (screen instanceof HTMLVideoElement) screen.currentTime = 0;
    turn(true);
    stage.append(screen);
    cinema.showModal();
    grow(false);
  });
  async function close() {
    if (!cinema.open || cinema.dataset.closing !== undefined) return;
    cinema.dataset.closing = "";
    const moving = grow(true);
    await moving?.finished;
    if (screen) pane.querySelector("img")!.after(screen);
    cinema.close(), moving?.cancel();
    delete cinema.dataset.closing;
    if (calm.matches) turn(false);
  }
  cinema.querySelector(".close")!.addEventListener("click", close);
  cinema.addEventListener("cancel", (e) => { e.preventDefault(), close(); });
  cinema.addEventListener("click", (e) => { if (e.target === cinema) close(); });
  cinema.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
  calm.addEventListener("change", () => { if (screen) turn(!calm.matches); });

  label();
  // fetched when the doors are drawn and the page has a moment
  const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
  if (playing) document.readyState === "complete" ? idle(begin) : addEventListener("load", () => idle(begin), { once: true });
}
