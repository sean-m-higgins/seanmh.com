/** An element the page is known to contain. */
export function $<E extends HTMLElement = HTMLElement>(id: string): E {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as E;
}

/** Text that only touches the DOM when it changes, so it is safe to set every frame. */
export class Text {
  private value: string | null = null;
  constructor(readonly el: HTMLElement) {}
  set(value: string): void {
    if (value === this.value) return;
    this.value = value;
    this.write(value);
  }
  protected write(value: string): void {
    this.el.textContent = value;
  }
}

/** Text in which [Space] is drawn as a key cap. */
export class KeyText extends Text {
  protected override write(value: string): void {
    this.el.replaceChildren(
      ...value.split(/[[\]]/).map((part, i) => {
        if (i % 2 === 0) return part;
        const key = document.createElement("kbd");
        key.className = "key";
        key.textContent = part;
        return key;
      })
    );
  }
}
