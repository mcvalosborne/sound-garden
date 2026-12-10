/**
 * Word card: the word in large type, its letters grouped into sound beads,
 * the target bead glowing, and a play button that speaks the whole word.
 *
 * Closes on the close button, Escape, or a tap outside the card, and puts
 * focus back where it was.
 */
import { layoutBeads } from "./beads.ts";
import { browserEnv, prepareWord, type AudioEnv } from "./audio.ts";
import {
  displayGrapheme,
  type Branch,
  type Plant,
  type Word,
} from "./data/types.ts";

export interface WordCardOptions {
  plant: Plant;
  branch: Branch;
  word: Word;
  onClose?: () => void;
  audioEnv?: AudioEnv;
}

const SVG = "http://www.w3.org/2000/svg";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The arch that joins the two halves of a split digraph. */
function bridgeArc(): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 100 20");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", "M 2 20 C 10 2, 90 2, 98 20");
  path.setAttribute("vector-effect", "non-scaling-stroke");
  svg.append(path);
  return svg;
}

function speakerIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none"/>' +
    '<path d="M15.5 9c1 .8 1.5 1.8 1.5 3s-.5 2.2-1.5 3M18 6.5c1.8 1.4 2.8 3.3 2.8 5.5s-1 4.1-2.8 5.5"/>';
  return svg;
}

export function renderBeads(word: Word): HTMLElement {
  const layout = layoutBeads(word);
  const row = el("div", "beads");
  row.style.gridTemplateColumns = `repeat(${layout.columns}, auto)`;
  row.setAttribute("aria-hidden", "true");

  for (const bridge of layout.bridges) {
    const b = el("div", `bead-bridge${bridge.target ? " is-target" : ""}`);
    b.style.gridColumn = `${bridge.from} / ${bridge.to + 1}`;
    b.append(bridgeArc());
    row.append(b);
  }
  for (const bead of layout.beads) {
    const classes = ["bead"];
    if (bead.target) classes.push("is-target");
    if (bead.split) classes.push(`is-split-${bead.split}`);
    const b = el("span", classes.join(" "), bead.letters);
    b.style.gridColumn = `${bead.col} / span ${bead.span}`;
    b.dataset.phoneme = bead.phoneme;
    row.append(b);
  }
  return row;
}

export function openWordCard(opts: WordCardOptions): () => void {
  const { plant, branch, word } = opts;
  const returnFocus = document.activeElement as HTMLElement | null;
  const spelling = displayGrapheme(branch.grapheme);

  const backdrop = el("div", "card-backdrop");
  const card = el("div", "card");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "card-word");
  card.setAttribute("aria-describedby", "card-caption");
  card.tabIndex = -1;

  const close = el("button", "card-close");
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  close.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  const title = el("h2", "visually-hidden", word.word);
  title.id = "card-word";

  const caption = el("p", "card-caption");
  caption.id = "card-caption";
  caption.append(
    el("span", "card-caption-spelling", spelling),
    document.createTextNode(` makes the ${plant.phoneme}\u00a0sound`),
  );

  // The slot keeps its height while the audio check runs, so nothing jumps.
  const playSlot = el("div", "card-play-slot");
  const play = el("button", "card-play");
  play.type = "button";
  play.hidden = true;
  play.append(speakerIcon(), el("span", "", "Hear it"));
  play.setAttribute("aria-label", `Hear the word ${word.word}`);
  playSlot.append(play);

  card.append(close, title, renderBeads(word), caption, playSlot);
  backdrop.append(card);
  document.body.append(backdrop);
  document.body.classList.add("has-card");

  let closed = false;
  const shut = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey, true);
    backdrop.remove();
    document.body.classList.remove("has-card");
    returnFocus?.focus();
    opts.onClose?.();
  };

  const focusables = () =>
    [close, play].filter((b) => !b.hidden) as HTMLElement[];

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      shut();
    } else if (e.key === "Tab") {
      // Keep focus inside the card.
      const list = focusables();
      const i = list.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      const next = e.shiftKey ? i - 1 : i + 1;
      list[(next + list.length) % list.length].focus();
    }
  }
  document.addEventListener("keydown", onKey, true);
  close.addEventListener("click", shut);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) shut();
  });

  // Focus the card, not the close button, so no focus ring shows on open.
  // Tab then moves between close and play.
  card.focus();

  prepareWord(word.word, opts.audioEnv ?? browserEnv()).then((speaker) => {
    if (closed || speaker.kind === "none") return;
    play.hidden = false;
    play.dataset.source = speaker.kind;
    play.addEventListener("click", () => speaker.play());
  });

  return shut;
}
