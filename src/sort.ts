/**
 * "Which branch?": an optional activity, opened from the leaf in the corner
 * of the plant view.
 *
 * It shows one word as plain text, with no beads and no highlighted
 * spelling, and a recorded voice asks "Where does rain belong? Drag the
 * word to the right branch.", lighting up each word as it is spoken.
 * Whichever branch the child picks, the right branch opens with the word's
 * flower marked, and the word appears in beads with its spelling glowing.
 *
 * Points (the owner's change to the brief, 2026-12-10): a right pick plays
 * a soft ding and opens one of ten buds. A wrong pick makes no sound and
 * takes nothing away: it just shows where the word grows. Ten buds end the
 * round; "Next round" starts again. Nothing is saved between visits.
 *
 * The child can tap a branch's tag, or drag the word onto it. Letting go
 * anywhere else just glides the word back.
 */
import { browserEnv, prepareWord, type AudioEnv } from "./audio.ts";
import { displayGrapheme, type Plant } from "./data/types.ts";
import { makeDraggable } from "./drag.ts";
import {
  promptUrl,
  promptWords,
  sortPromptFile,
  sortPromptText,
  type SortPromptTimings,
} from "./narration.ts";
import { createNarrator } from "./narrator.ts";
import type { PlantView } from "./plant.ts";
import { renderBeads } from "./wordcard.ts";

/** Right picks needed to finish a round. */
export const ROUND_POINTS = 10;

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
  const buds = document.createElement("div");
  buds.className = "sort-buds";
  buds.setAttribute("role", "img");
  const budEls = Array.from({ length: ROUND_POINTS }, () => {
    const b = document.createElement("span");
    b.className = "sort-bud";
    return b;
  });
  const budCount = document.createElement("span");
  budCount.className = "sort-bud-count";
  buds.append(...budEls, budCount);
  wordRow.append(wordSlot, play, buds);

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
  let points = 0;
  let round = 1;
  let roundDone = false;

  function showPoints() {
    budEls.forEach((b, i) => b.classList.toggle("is-open", i < points));
    budCount.textContent = `${points} of ${ROUND_POINTS}`;
    buds.setAttribute("aria-label", `${points} of ${ROUND_POINTS} points, round ${round}`);
    panel.dataset.points = String(points);
  }
  showPoints();

  // Voice: the question for each word, with word timings loaded up front,
  // because narration has to start inside the tap with nothing to wait for.
  const narrator = createNarrator();
  const voiceBase = (name: string) => promptUrl(env.baseUrl, env.voice, name);
  let timings: SortPromptTimings = {};
  fetch(`${voiceBase(`where-${plant.id}`)}.json`)
    .then((r) => (r.ok ? r.json() : {}))
    .then((t: SortPromptTimings) => (timings = t))
    .catch(() => {});
  const dingUrl = `${env.baseUrl}audio/ding.wav`;
  let speak: (() => void) | null = null;
  let stopDrag: (() => void) | null = null;
  play.addEventListener("click", () => {
    narrator.stop();
    speak?.();
  });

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
      onDrop: (target) => answer([...view.element.querySelectorAll(".tag")].indexOf(target)),
    });
    wordSlot.setAttribute("aria-label", word.word);
    // The question, word by word, so each word can light up as it is spoken.
    const text = sortPromptText(word.word);
    const spans = promptWords(text).map((w) => {
      const span = document.createElement(w === word.word ? "strong" : "span");
      span.className = "sort-prompt-word";
      span.textContent = w;
      return span;
    });
    message.replaceChildren(...spans.flatMap((sp, i) => (i ? [document.createTextNode(" "), sp] : [sp])));
    const t = timings[word.word];
    narrator.play([
      {
        src: `${voiceBase(sortPromptFile(word.word))}.mp3`,
        words: t?.text === text ? t.words : undefined,
        onWord: (i) => spans.forEach((sp, j) => sp.classList.toggle("is-reading", j === i)),
      },
    ]);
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

  function answer(picked: number) {
    if (!current || answered) return;
    answered = true;
    narrator.stop();
    const branch = plant.branches[current.branch];
    const word = branch.words[current.word];
    const right = picked === current.branch;
    if (right) {
      points = Math.min(ROUND_POINTS, points + 1);
      narrator.play([{ src: dingUrl }]);
      showPoints();
    }
    // Right or wrong, show where the word grows. A wrong pick costs nothing.
    view.openBranch(current.branch, { chosen: current.word });
    stopDrag?.();
    stopDrag = null;
    wordSlot.replaceChildren(renderBeads(word));
    wordSlot.classList.add("has-beads");
    const where = `${word.word} grows on the ${displayGrapheme(branch.grapheme)} branch.`;
    roundDone = points >= ROUND_POINTS;
    message.textContent = roundDone
      ? `${right ? "Yes! " : ""}${where} That's ${ROUND_POINTS} words on their branches.`
      : `${right ? "Yes! " : ""}${where}`;
    panel.classList.toggle("is-round-done", roundDone);
    nextBtn.textContent = roundDone ? "Next round" : "Next word";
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
    narrator.stop();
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
    if (roundDone) {
      round++;
      points = 0;
      roundDone = false;
      panel.classList.remove("is-round-done");
      showPoints();
    }
    show(next());
    view.focusFirst();
  });

  return {
    destroy() {
      narrator.stop();
      document.removeEventListener("keydown", onKey, true);
      stopDrag?.();
      leaf.remove();
      panel.remove();
    },
  };
}
