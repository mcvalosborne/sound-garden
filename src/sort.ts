/**
 * "Which branch?": an optional activity, opened from the leaf in the corner
 * of the plant view.
 *
 * It shows one word as plain text, with no beads and no highlighted
 * spelling. The child taps the branch they think it grows on. Whichever
 * branch they tap, the right branch opens with the word's flower marked,
 * and the word appears in beads with its spelling glowing. The same thing
 * happens for a right or a wrong tap: no score, no sound effect, no
 * failure state, no praise.
 *
 * The child can tap a branch's tag, or drag the word onto it. Letting go
 * anywhere else just glides the word back.
 */
import { browserEnv, prepareWord, type AudioEnv } from "./audio.ts";
import { displayGrapheme, type Plant } from "./data/types.ts";
import { makeDraggable } from "./drag.ts";
import type { PlantView } from "./plant.ts";
import { renderBeads } from "./wordcard.ts";

export interface SortItem {
  branch: number;
  word: number;
}

/**
 * Words in a shuffled order, each once before any repeats, and never the
 * same word twice in a row across rounds.
 */
export function wordQueue(
  plant: Plant,
  random: () => number = Math.random,
): () => SortItem {
  const all: SortItem[] = plant.branches.flatMap((b, branch) =>
    b.words.map((_, word) => ({ branch, word })),
  );
  let queue: SortItem[] = [];
  let last: SortItem | undefined;
  return () => {
    if (queue.length === 0) {
      queue = [...all];
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
      if (
        last &&
        queue.length > 1 &&
        queue[0].branch === last.branch &&
        queue[0].word === last.word
      ) {
        queue.push(queue.shift()!);
      }
    }
    last = queue.shift()!;
    return last;
  };
}

export interface SortOptions {
  audioEnv?: AudioEnv;
  random?: () => number;
}

const LEAF_ICON =
  '<svg viewBox="0 0 32 32" aria-hidden="true">' +
  '<path class="sort-leaf-blade" d="M5 27 C 5 14, 13 5, 27 5 C 27 19, 18 27, 5 27 Z"/>' +
  '<path class="sort-leaf-rib" d="M5 27 C 12 20, 18 13, 24 8"/></svg>';

function button(className: string, text: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = className;
  b.textContent = text;
  return b;
}

export function attachSort(
  view: PlantView,
  plant: Plant,
  opts: SortOptions = {},
): { destroy(): void } {
  const next = wordQueue(plant, opts.random);
  const env = opts.audioEnv ?? browserEnv();

  const leaf = button("sort-leaf", "");
  leaf.innerHTML = `${LEAF_ICON}<span>Which branch?</span>`;
  view.stage.append(leaf);

  const panel = document.createElement("section");
  panel.className = "sort-panel";
  panel.setAttribute("aria-label", "Which branch?");
  panel.hidden = true;

  const wordRow = document.createElement("div");
  wordRow.className = "sort-word-row";
  const wordSlot = document.createElement("div");
  wordSlot.className = "sort-word";
  const play = button("sort-play", "Hear it");
  play.hidden = true;
  wordRow.append(wordSlot, play);

  const message = document.createElement("p");
  message.className = "sort-message";
  message.setAttribute("aria-live", "polite");

  const actions = document.createElement("div");
  actions.className = "sort-actions";
  const nextBtn = button("sort-next", "Next word");
  const done = button("sort-done", "Done");
  actions.append(nextBtn, done);

  panel.append(wordRow, message, actions);
  view.element.append(panel);

  let current: SortItem | null = null;
  let answered = false;
  let speak: (() => void) | null = null;
  let stopDrag: (() => void) | null = null;
  play.addEventListener("click", () => speak?.());

  function show(item: SortItem) {
    current = item;
    answered = false;
    view.closeBranch();
    const word = plant.branches[item.branch].words[item.word];
    // The word sits on a chip the child can drag onto a branch.
    const chip = document.createElement("span");
    chip.className = "sort-chip";
    chip.textContent = word.word;
    wordSlot.replaceChildren(chip);
    wordSlot.classList.remove("has-beads");
    stopDrag?.();
    stopDrag = makeDraggable(chip, {
      enabled: () => !answered,
      targetAt: (x, y) =>
        document.elementFromPoint(x, y)?.closest<HTMLElement>(".tag:not([hidden])") ?? null,
      onDrop: () => answer(),
    });
    wordSlot.setAttribute("aria-label", word.word);
    message.textContent = "Which branch does it grow on?";
    nextBtn.hidden = true;
    panel.dataset.word = word.word;

    play.hidden = true;
    speak = null;
    prepareWord(word.word, env).then((speaker) => {
      if (current !== item || speaker.kind === "none") return;
      speak = speaker.play;
      play.hidden = false;
    });
  }

  function answer() {
    if (!current || answered) return;
    answered = true;
    const branch = plant.branches[current.branch];
    const word = branch.words[current.word];
    // Same result for a right or a wrong tap: show where the word grows.
    view.openBranch(current.branch, { chosen: current.word });
    stopDrag?.();
    stopDrag = null;
    wordSlot.replaceChildren(renderBeads(word));
    wordSlot.classList.add("has-beads");
    message.textContent = `${word.word} grows on the ${displayGrapheme(branch.grapheme)} branch.`;
    nextBtn.hidden = false;
    nextBtn.focus({ preventScroll: true });
  }

  function start() {
    view.element.classList.add("is-sorting");
    leaf.hidden = true;
    panel.hidden = false;
    view.setTagHandler(answer);
    document.addEventListener("keydown", onKey, true);
    show(next());
    view.focusFirst();
  }

  function stop() {
    view.element.classList.remove("is-sorting");
    view.setTagHandler(null);
    view.closeBranch();
    document.removeEventListener("keydown", onKey, true);
    panel.hidden = true;
    leaf.hidden = false;
    current = null;
    stopDrag?.();
    stopDrag = null;
    leaf.focus({ preventScroll: true });
  }

  // Escape leaves the activity (an open word card handles its own Escape first).
  function onKey(e: KeyboardEvent) {
    if (e.key !== "Escape" || document.querySelector(".card-backdrop")) return;
    e.preventDefault();
    e.stopPropagation();
    stop();
  }

  leaf.addEventListener("click", start);
  done.addEventListener("click", stop);
  nextBtn.addEventListener("click", () => {
    show(next());
    view.focusFirst();
  });

  return {
    destroy() {
      document.removeEventListener("keydown", onKey, true);
      stopDrag?.();
      leaf.remove();
      panel.remove();
    },
  };
}
