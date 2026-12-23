// Opens a piece over the page: it grows out of its window to the whole screen.
// The full picture is only fetched now; until it is there the one from the window shows.
export function hangViewer(dialog: HTMLDialogElement) {
  const zoom = dialog.querySelector<HTMLButtonElement>(".zoom")!, image = zoom.querySelector("img")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let title = "", from: HTMLElement | undefined, wanted = "";

  const actual = (on: boolean) => {
    zoom.setAttribute("aria-pressed", String(on));
    zoom.setAttribute("aria-label", `${title}: actual size`);
  };
  /** From where the piece hangs to where it is now, or back. */
  const travel = (back: boolean) => {
    const a = from!.getBoundingClientRect(), b = image.getBoundingClientRect();
    if (calm.matches || !b.width || a.bottom < 0 || a.top > innerHeight) return;
    const small = `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`;
    image.style.transformOrigin = "0 0";
    return image.animate({ transform: back ? ["none", small] : [small, "none"] }, { duration: back ? 420 : 620, easing: "cubic-bezier(0.5, 0.05, 0.1, 1)", fill: back ? "forwards" : "none" });
  };

  addEventListener("click", async (e) => {
    const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[data-full]");
    if (!link || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const hung = link.closest("section")!.querySelector<HTMLImageElement>(".pane img")!;
    from = hung, title = link.dataset.full!, wanted = link.href;
    const width = hung.width, W = +hung.getAttribute("width")!, H = +hung.getAttribute("height")!;
    image.width = W, image.height = H, image.alt = hung.alt;
    image.src = hung.currentSrc || hung.src;
    dialog.style.setProperty("--ratio", String(W / H));
    dialog.style.setProperty("--actual", `${Math.max(W / devicePixelRatio, width)}px`);
    dialog.setAttribute("aria-label", title);
    actual(false);
    dialog.showModal();
    const moving = travel(false);
    const full = new Image();
    full.src = link.href;
    await Promise.all([full.decode().catch(() => {}), moving?.finished.catch(() => {})]);
    if (dialog.open && wanted === link.href) image.src = link.href;
  });

  async function close() {
    if (!dialog.open || dialog.dataset.closing) return;
    dialog.dataset.closing = "";
    actual(false);
    dialog.scrollTo(0, 0);
    const moving = travel(true);
    await moving?.finished;
    dialog.close(), moving?.cancel();
    delete dialog.dataset.closing;
  }
  dialog.querySelector(".close")!.addEventListener("click", close);
  dialog.addEventListener("cancel", (e) => { e.preventDefault(), close(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) close(); });
  zoom.addEventListener("click", (e) => {
    const on = zoom.getAttribute("aria-pressed") !== "true", box = image.getBoundingClientRect();
    // a click with the keyboard has no place: then the middle
    const x = e.detail ? (e.clientX - box.left) / box.width : 0.5, y = e.detail ? (e.clientY - box.top) / box.height : 0.5;
    actual(on);
    if (on) dialog.scrollTo(x * image.offsetWidth - innerWidth / 2, y * image.offsetHeight - innerHeight / 2);
  });
  // with nothing to scroll in here, the page behind must not go on riding
  dialog.addEventListener("wheel", (e) => { if (dialog.scrollHeight <= dialog.clientHeight) e.preventDefault(); }, { passive: false });
}
