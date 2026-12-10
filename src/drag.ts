/**
 * Drag something onto a target, by touch, mouse or pen.
 *
 * Uses pointer events (the browser's own drag-and-drop does not work with
 * touch on iPads). A copy of the handle follows the finger; the target under
 * it is marked; letting go on a target calls onDrop, anywhere else the copy
 * glides back. A press that barely moves is not a drag, so taps stay taps.
 *
 * This is an extra way in, never the only one: every target is also a
 * button that works by tap and keyboard.
 */

export interface DragOptions {
  /** The drop target under a screen point, if any. */
  targetAt(x: number, y: number): HTMLElement | null;
  onDrop(target: HTMLElement): void;
  /** Whether a drag may start right now. */
  enabled?: () => boolean;
}

/** Movement (px) before a press becomes a drag. */
const THRESHOLD = 8;

const reducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

export function makeDraggable(
  handle: HTMLElement,
  opts: DragOptions,
): () => void {
  handle.classList.add("is-draggable");

  let pointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let ghost: HTMLElement | null = null;
  let offsetX = 0;
  let offsetY = 0;
  let over: HTMLElement | null = null;

  function setOver(target: HTMLElement | null) {
    if (target === over) return;
    over?.classList.remove("is-drop-target");
    target?.classList.add("is-drop-target");
    over = target;
  }

  function startGhost(x: number, y: number) {
    const rect = handle.getBoundingClientRect();
    offsetX = startX - rect.left;
    offsetY = startY - rect.top;
    ghost = handle.cloneNode(true) as HTMLElement;
    ghost.classList.add("drag-ghost");
    ghost.removeAttribute("id");
    ghost.setAttribute("aria-hidden", "true");
    // The copy lives outside its old parent, so carry the text styles over.
    const cs = getComputedStyle(handle);
    for (const prop of ["fontFamily", "fontSize", "fontWeight", "fontVariationSettings", "lineHeight", "color", "letterSpacing"] as const) {
      ghost.style[prop] = cs[prop];
    }
    ghost.style.boxSizing = "border-box";
    Object.assign(ghost.style, {
      position: "fixed",
      left: "0",
      top: "0",
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      margin: "0",
      pointerEvents: "none",
      zIndex: "20",
    });
    document.body.append(ghost);
    handle.classList.add("is-lifted");
    moveGhost(x, y);
  }

  function moveGhost(x: number, y: number) {
    if (!ghost) return;
    ghost.style.transform = `translate(${x - offsetX}px, ${y - offsetY}px)`;
  }

  /** Animate the copy to a point, then remove it. */
  function settle(
    toX: number,
    toY: number,
    shrink: boolean,
    then?: () => void,
  ) {
    const g = ghost;
    ghost = null;
    handle.classList.remove("is-lifted");
    if (!g) return then?.();
    if (reducedMotion()) {
      g.remove();
      return then?.();
    }
    const from = g.style.transform;
    const to = `translate(${toX}px, ${toY}px)${shrink ? " scale(0.4)" : ""}`;
    const anim = g.animate(
      [
        { transform: from, opacity: 1 },
        { transform: to, opacity: shrink ? 0 : 1 },
      ],
      {
        duration: shrink ? 260 : 380,
        easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
      },
    );
    anim.onfinish = () => {
      g.remove();
      then?.();
    };
  }

  function end(e: PointerEvent, cancelled: boolean) {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    if (handle.hasPointerCapture(e.pointerId))
      handle.releasePointerCapture(e.pointerId);
    if (!ghost) return; // a tap, not a drag
    const target = cancelled ? null : opts.targetAt(e.clientX, e.clientY);
    setOver(null);
    if (target) {
      const t = target.getBoundingClientRect();
      const g = ghost.getBoundingClientRect();
      settle(
        t.left + t.width / 2 - g.width / 2,
        t.top + t.height / 2 - g.height / 2,
        true,
        () => opts.onDrop(target),
      );
    } else {
      // Glide back home. No failure: the word just returns.
      const home = handle.getBoundingClientRect();
      settle(home.left, home.top, false);
    }
  }

  const onDown = (e: PointerEvent) => {
    if (pointerId !== null || (opts.enabled && !opts.enabled())) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    handle.setPointerCapture(e.pointerId);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    if (!ghost) {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) < THRESHOLD)
        return;
      startGhost(e.clientX, e.clientY);
    }
    e.preventDefault();
    moveGhost(e.clientX, e.clientY);
    setOver(opts.targetAt(e.clientX, e.clientY));
  };

  const onUp = (e: PointerEvent) => end(e, false);
  const onCancel = (e: PointerEvent) => end(e, true);

  handle.addEventListener("pointerdown", onDown);
  handle.addEventListener("pointermove", onMove);
  handle.addEventListener("pointerup", onUp);
  handle.addEventListener("pointercancel", onCancel);

  return () => {
    handle.classList.remove("is-draggable", "is-lifted");
    handle.removeEventListener("pointerdown", onDown);
    handle.removeEventListener("pointermove", onMove);
    handle.removeEventListener("pointerup", onUp);
    handle.removeEventListener("pointercancel", onCancel);
    setOver(null);
    ghost?.remove();
    ghost = null;
  };
}
