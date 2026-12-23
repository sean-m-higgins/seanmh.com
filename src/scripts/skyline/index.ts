// Brings the footer to life as it comes near, and stops it whenever nobody can see it.
import type { View } from "./picture";

type Stage = Awaited<ReturnType<(typeof import("./stage"))["open"]>>;

export function bringToLife(figure: HTMLElement) {
  const button = figure.querySelector("button")!, calm = matchMedia("(prefers-reduced-motion: reduce)"), upright = matchMedia("(max-aspect-ratio: 1/1)");
  let stage: Stage | undefined, loading: AbortController | undefined;
  let near = false, seen = false, paused = false, moved = true;
  let clock = 0, rate = 0, last = 0, request = 0, rows = [0, 1];

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // pausing and going on again take half a second: nothing here stops dead
    rate = Math.max(0, Math.min(1, rate + (paused ? -dt : dt) * 2));
    clock += dt * rate;
    if (moved) {
      // on an upright tablet the picture is taller than its frame, and stands on the bottom edge
      const { bottom, width } = figure.getBoundingClientRect(), { canvas } = stage!, spare = 200;
      const height = (width * canvas.height) / canvas.width, top = bottom - height;
      rows = [(-top - spare) / height, (innerHeight - top + spare) / height];
      moved = false;
    }
    stage!.frame(clock, rows[0], rows[1]);
    request = paused && !rate ? 0 : requestAnimationFrame(tick);
  }
  /** Run, or stop, as things are now. */
  function update() {
    const run = stage && seen && !document.hidden;
    if (!run) cancelAnimationFrame(request), (request = 0);
    else if (!request && !(paused && !rate && !moved)) (last = performance.now()), (request = requestAnimationFrame(tick));
  }

  function end() {
    loading?.abort();
    cancelAnimationFrame(request), (request = 0);
    stage?.canvas.remove(), stage?.close(), (stage = undefined);
    button.hidden = true;
  }
  /** Something went wrong: the finished still, at full size. */
  function still() {
    end();
    for (const s of figure.querySelectorAll<HTMLSourceElement>("source[data-still]")) s.media = s.dataset.still!;
  }
  async function begin() {
    end();
    if (!near || calm.matches) return;
    const mine = (loading = new AbortController());
    try {
      const view: View = upright.matches ? "phone" : "desktop";
      const [{ open }, { sizeFor }] = await Promise.all([import("./stage"), import("./picture")]);
      const made = await open(view, sizeFor(view, figure.clientWidth * devicePixelRatio), mine.signal);
      if (mine.signal.aborted) return made.close();
      stage = made;
      clock = rate = 0;
      made.canvas.setAttribute("aria-hidden", "true");
      made.canvas.addEventListener("contextlost", still);
      made.frame(0, 0, 1);
      figure.querySelector("picture")!.after(made.canvas);
      made.canvas.animate({ opacity: [0, 1] }, { duration: 750, easing: "ease-out" });
      button.hidden = false;
      moved = true;
      update();
    } catch (e) {
      if (mine.signal.aborted) return;
      console.warn("The skyline stays still:", e);
      still();
    }
  }

  new IntersectionObserver(([e], o) => {
    if (!e.isIntersecting) return;
    near = true, o.disconnect(), begin();
  }, { rootMargin: "1200px 0px" }).observe(figure);
  new IntersectionObserver((l) => {
    seen = l.at(-1)!.isIntersecting;
    if (!seen) stage?.unseen(clock);
    update();
  }).observe(figure);
  const shift = () => { (moved = true), update(); };
  addEventListener("scroll", shift, { passive: true });
  new ResizeObserver(shift).observe(document.body);
  document.addEventListener("visibilitychange", update);
  calm.addEventListener("change", begin), upright.addEventListener("change", begin);
  button.addEventListener("click", () => {
    paused = !paused;
    button.setAttribute("aria-label", paused ? "Play the moving picture" : "Pause the moving picture");
    button.classList.toggle("paused", paused);
    update();
  });
}
