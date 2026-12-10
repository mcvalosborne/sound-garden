/**
 * Plant view: one sound, its branches (spellings) and flowers (words).
 *
 * Tap a branch's spelling tag and the view moves in on it while its flowers
 * open around the tip. Tap a flower for the word card. Tap the tag again,
 * tap the background, or press Escape to close the branch.
 *
 * Drawing is SVG. Every tappable thing is a real <button> laid over the
 * drawing, so touch, mouse and keyboard all work the same way.
 *
 * Keyboard: Tab or arrow keys between tags; Enter opens a branch and moves
 * to its first flower; arrow keys move between flowers; Escape closes.
 */
import { displayGrapheme, type Plant } from "./data/types.ts";
import {
  FLOWER_HIT,
  flowerLabel,
  layoutPlant,
  OPEN_VIEW,
  openBounds,
  TAG_H,
  TAG_W,
  WORLD,
  type Point,
} from "./draw/layout.ts";
import {
  BRANCH_COLOURS,
  branchLeaves,
  branchPath,
  bud,
  flower,
  pedicel,
  soil,
  stem,
  svg,
} from "./draw/shapes.ts";
import { openWordCard } from "./wordcard.ts";

export interface PlantView {
  element: HTMLElement;
  /** Re-measure after the container changes size. */
  resize(): void;
  /** Move keyboard focus to the first spelling tag. */
  focusFirst(): void;
  /** The drawing area, for controls that float over it. */
  stage: HTMLElement;
  /** Open a branch. Optionally mark one of its flowers and move focus to it. */
  openBranch(i: number, opts?: { chosen?: number; focus?: boolean }): void;
  closeBranch(): void;
  /**
   * Take over what a tag tap does (for the "Which branch?" activity).
   * While set, tapping bare ground no longer closes a branch. Pass null to restore.
   */
  setTagHandler(fn: ((i: number) => void) | null): void;
  destroy(): void;
}

export interface PlantViewOptions {
  /** Extra controls for the header, such as a way back to the garden. */
  headerStart?: HTMLElement;
  /** Escape with no branch open: used to go back to the garden. */
  onEscape?: () => void;
  /** Play the entrance: branches spread out from the stem. */
  entering?: boolean;
}

/** Place a button over the drawing, in world units. */
function place(
  node: HTMLElement,
  centre: Point,
  w: number,
  h: number,
  offsetY = 0,
) {
  node.style.left = `calc(var(--u) * ${(centre.x - w / 2).toFixed(1)})`;
  node.style.top = `calc(var(--u) * ${(centre.y - h / 2 + offsetY).toFixed(1)})`;
  node.style.width = `calc(var(--u) * ${w})`;
  node.style.height = `calc(var(--u) * ${h})`;
}

export function mountPlant(
  plant: Plant,
  opts: PlantViewOptions = {},
): PlantView {
  const layout = layoutPlant(plant.branches.map((b) => b.words.length));
  const openFrames = layout.branches.map((b, i) =>
    openBounds(b, plant.branches[i].words.map((w) => w.word)),
  );

  const element = document.createElement("section");
  element.className = "plant-view";
  element.setAttribute("aria-label", `The ${plant.phoneme} plant`);

  const header = document.createElement("header");
  header.className = "plant-head";
  if (opts.headerStart) header.append(opts.headerStart);
  const title = document.createElement("h1");
  title.className = "plant-title";
  title.innerHTML = `<span class="plant-phoneme"></span><span class="plant-label"></span>`;
  title.querySelector(".plant-phoneme")!.textContent = plant.phoneme;
  title.querySelector(".plant-label")!.textContent = plant.label;
  header.append(title);

  const stage = document.createElement("div");
  stage.className = "stage";
  const world = document.createElement("div");
  world.className = "world";
  const drawing = svg("svg", {
    viewBox: `0 0 ${WORLD} ${WORLD}`,
    class: "drawing",
    "aria-hidden": "true",
  });
  const hits = document.createElement("div");
  hits.className = "hits";
  world.append(drawing, hits);
  stage.append(world);
  element.append(header, stage);
  if (opts.entering) {
    element.classList.add("is-entering");
    setTimeout(() => element.classList.remove("is-entering"), 1400);
  }

  drawing.append(soil(layout), stem(layout));

  const groups: SVGGElement[] = [];
  const tags: HTMLButtonElement[] = [];
  const flowerSets: HTMLButtonElement[][] = [];
  const flowerBoxes: HTMLElement[] = [];

  plant.branches.forEach((branch, i) => {
    const b = layout.branches[i];
    const colour = BRANCH_COLOURS[i % BRANCH_COLOURS.length];
    const spelling = displayGrapheme(branch.grapheme);
    const groupId = `branch-${plant.id}-${i}`;

    // Drawing: branch, leaves, bud, then the flowers (hidden until open).
    const blooms = svg("g", { class: "blooms" });
    b.flowers.forEach((p, n) => {
      blooms.append(pedicel(b.tip, p, n % 2 ? 0.08 : -0.08));
      const head = flower(colour, `${plant.id}-${branch.words[n].word}`);
      const bloom = svg("g", { class: "bloom" }, head);
      bloom.style.setProperty("--n", String(n));
      blooms.append(
        svg(
          "g",
          { transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})` },
          bloom,
        ),
      );
    });
    const g = svg(
      "g",
      { class: "branch" },
      svg("path", { class: "branch-line", d: branchPath(b) }),
      ...branchLeaves(b, `${plant.id}-${branch.grapheme}`),
      bud(b, colour),
      blooms,
    );
    drawing.append(g);
    groups.push(g);

    // Spelling tag.
    const tag = document.createElement("button");
    tag.type = "button";
    tag.className = "tag";
    tag.textContent = spelling;
    tag.style.setProperty("--colour", colour);
    tag.setAttribute("aria-expanded", "false");
    tag.setAttribute("aria-controls", groupId);
    tag.setAttribute("aria-label", `${spelling}: ${branch.words.length} words`);
    place(tag, b.tag, TAG_W, TAG_H);
    tag.addEventListener("click", () => {
      if (tagHandler) tagHandler(i);
      else if (openIndex === i) close();
      else open(i);
    });
    tag.addEventListener("pointerenter", () => g.classList.add("is-hover"));
    tag.addEventListener("pointerleave", () => g.classList.remove("is-hover"));
    tags.push(tag);

    // Flower buttons: the word sits under each flower.
    const box = document.createElement("div");
    box.className = "flowers";
    box.id = groupId;
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", `Words with ${spelling}`);
    box.hidden = true;
    const buttons = branch.words.map((word, n) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "flower";
      btn.style.setProperty("--n", String(n));
      const label = document.createElement("span");
      label.className = "flower-word";
      label.textContent = word.word;
      btn.append(label);
      // The button is the flower. Its word sits outside the ring, away
      // from the tip, and is part of the button so it can be tapped too.
      const at = b.flowers[n];
      place(btn, at, FLOWER_HIT, FLOWER_HIT);
      const spot = flowerLabel(b.tip, at, word.word);
      const shiftX = { start: "0%", middle: "-50%", end: "-100%" }[spot.align];
      label.style.left = `calc(var(--u) * ${(spot.x - at.x + FLOWER_HIT / 2).toFixed(1)})`;
      label.style.top = `calc(var(--u) * ${(spot.y - at.y + FLOWER_HIT / 2).toFixed(1)})`;
      label.style.transform = `translate(${shiftX}, -50%)`;
      btn.addEventListener("click", () =>
        openWordCard({ plant, branch, word }),
      );
      box.append(btn);
      return btn;
    });
    flowerSets.push(buttons);
    flowerBoxes.push(box);
    hits.append(box);
  });
  // Tags go last so they sit above any flower edge.
  hits.append(...tags);

  let openIndex: number | null = null;

  function applyCamera() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (w === 0 || h === 0) return;
    // Fit the closed plant's outline, not the whole square world.
    const { left, right, top, bottom } = layout.bounds;
    const fit = Math.min(w / (right - left), h / (bottom - top)) * 0.98;
    world.style.setProperty("--u", `${fit}px`);
    let scale = 1;
    let cx = (left + right) / 2;
    let cy = (top + bottom) / 2;
    if (openIndex !== null) {
      // Frame the open ring and its words, as large as fits but no larger
      // than OPEN_VIEW allows, and never smaller than the closed plant.
      const f = openFrames[openIndex];
      const fitOpen = Math.min(w / (f.right - f.left), h / (f.bottom - f.top)) * 0.94;
      scale = Math.max(1, Math.min(fitOpen, Math.min(w, h) / OPEN_VIEW) / fit);
      cx = (f.left + f.right) / 2;
      cy = (f.top + f.bottom) / 2;
    }
    const tx = w / 2 - scale * fit * cx;
    const ty = h / 2 - scale * fit * cy;
    world.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${scale.toFixed(3)})`;
  }

  let tagHandler: ((i: number) => void) | null = null;

  function open(i: number, focusFlower: number | null = 0) {
    if (openIndex !== null) close(false);
    openIndex = i;
    element.classList.add("has-open");
    groups.forEach((g, n) =>
      g.classList.toggle(n === i ? "is-open" : "is-dim", true),
    );
    tags.forEach((t, n) => {
      t.setAttribute("aria-expanded", String(n === i));
      t.classList.toggle("is-open", n === i);
      t.hidden = n !== i;
    });
    flowerBoxes[i].hidden = false;
    applyCamera();
    if (focusFlower !== null) flowerSets[i][focusFlower]?.focus({ preventScroll: true });
  }

  function close(refocus = true) {
    if (openIndex === null) return;
    const i = openIndex;
    openIndex = null;
    element.classList.remove("has-open");
    groups.forEach((g) => g.classList.remove("is-open", "is-dim"));
    tags.forEach((t) => {
      t.hidden = false;
      t.classList.remove("is-open");
      t.setAttribute("aria-expanded", "false");
    });
    flowerBoxes[i].hidden = true;
    flowerSets[i].forEach((f) => f.classList.remove("is-chosen"));
    applyCamera();
    if (refocus) tags[i].focus({ preventScroll: true });
  }

  function step(
    list: HTMLElement[],
    current: HTMLElement,
    key: string,
  ): boolean {
    const i = list.indexOf(current);
    if (i < 0) return false;
    let next: number;
    if (key === "ArrowRight" || key === "ArrowDown")
      next = (i + 1) % list.length;
    else if (key === "ArrowLeft" || key === "ArrowUp")
      next = (i - 1 + list.length) % list.length;
    else if (key === "Home") next = 0;
    else if (key === "End") next = list.length - 1;
    else return false;
    list[next].focus({ preventScroll: true });
    return true;
  }

  element.addEventListener("keydown", (e) => {
    const target = e.target as HTMLElement;
    if (e.key === "Escape") {
      e.preventDefault();
      if (openIndex !== null) close();
      else opts.onEscape?.();
      return;
    }
    const list = openIndex !== null ? flowerSets[openIndex] : tags;
    if (step(list, target, e.key)) e.preventDefault();
  });

  // A tap on bare ground closes the open branch.
  stage.addEventListener("click", (e) => {
    if (tagHandler) return;
    if (openIndex !== null && !(e.target as HTMLElement).closest("button"))
      close();
  });

  const observer = new ResizeObserver(() => applyCamera());
  observer.observe(stage);

  return {
    element,
    resize: applyCamera,
    focusFirst: () => tags[0]?.focus({ preventScroll: true }),
    stage,
    openBranch(i, o = {}) {
      open(i, o.focus && o.chosen !== undefined ? o.chosen : null);
      if (o.chosen !== undefined) flowerSets[i][o.chosen]?.classList.add("is-chosen");
    },
    closeBranch: () => close(false),
    setTagHandler(fn) {
      tagHandler = fn;
    },
    destroy() {
      observer.disconnect();
      element.remove();
    },
  };
}
