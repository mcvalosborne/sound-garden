/**
 * "Odd one out": an optional activity, opened from the button in the corner
 * of the plant view, under "Which branch?".
 *
 * Three words: two with this plant's sound (from different spellings where
 * possible) and one from another grown plant. The child can hear each word,
 * then taps the one that does not have the sound. Whatever they tap, all
 * three words turn into beads with their spellings glowing, the odd word is
 * labelled with its own sound, and one sentence says which sound each has.
 * Right and wrong taps show the same thing: no score, no failure state, no
 * praise, no sound effect.
 *
 * Narration: when a round starts, a recorded voice reads the question,
 * lighting up each word as it is spoken, then reads the three words in turn,
 * lighting up each one. "Listen again" repeats it. Any tap stops it.
 */
import { browserEnv, clipUrl, prepareWord, type AudioEnv } from "./audio.ts";
import type { Plant, Word } from "./data/types.ts";
import {
  exampleWord,
  oddPromptText,
  promptUrl,
  promptWords,
  type PromptTimings,
} from "./narration.ts";
import { createNarrator, type NarrationStep } from "./narrator.ts";
import type { PlantView } from "./plant.ts";
import { renderBeads } from "./wordcard.ts";

export interface OddItem {
  plant: Plant;
  branch: number;
  word: number;
}

export interface OddRound {
  items: OddItem[];
  /** Index in items of the word without the target sound. */
  odd: number;
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A queue that deals every item once, reshuffled, before any repeats. */
function dealer<T>(all: T[], random: () => number): () => T {
  let queue: T[] = [];
  return () => {
    if (queue.length === 0) queue = shuffle(all, random);
    return queue.shift()!;
  };
}

const wordOf = (item: OddItem): Word =>
  item.plant.branches[item.branch].words[item.word];

const hasSound = (word: Word, phoneme: string) =>
  word.segments.some((s) => s.phoneme === phoneme);

/** Words that can be the odd one out: from another plant, and without the target sound. */
export function oddCandidates(target: Plant, others: Plant[]): OddItem[] {
  return others
    .filter((p) => p.id !== target.id && p.status === "ready")
    .flatMap((plant) =>
      plant.branches.flatMap((b, branch) =>
        b.words.map((_, word) => ({ plant, branch, word })),
      ),
    )
    .filter((item) => !hasSound(wordOf(item), target.phoneme));
}

/**
 * Rounds of three words. Each target word and each odd word is used once
 * before any repeats; the odd word's position is random.
 */
export function oddRounds(
  target: Plant,
  others: Plant[],
  random: () => number = Math.random,
): () => OddRound {
  const same: OddItem[] = target.branches.flatMap((b, branch) =>
    b.words.map((_, word) => ({ plant: target, branch, word })),
  );
  const oddPool = oddCandidates(target, others);
  if (same.length < 2 || oddPool.length === 0) {
    throw new Error(
      `Odd one out needs 2 ${target.phoneme} words and 1 other word`,
    );
  }
  const nextSame = dealer(same, random);
  const nextOdd = dealer(oddPool, random);
  const branchCount = target.branches.filter((b) => b.words.length > 0).length;

  return () => {
    const first = nextSame();
    let second = nextSame();
    // Different spellings when the plant has more than one; never the same word.
    for (let tries = 0; tries < same.length * 2; tries++) {
      const sameWord =
        second.branch === first.branch && second.word === first.word;
      const sameBranch = branchCount > 1 && second.branch === first.branch;
      if (!sameWord && !sameBranch) break;
      second = nextSame();
    }
    const odd = Math.floor(random() * 3);
    const items = [first, second];
    items.splice(odd, 0, nextOdd());
    return { items, odd };
  };
}

export interface OddOptions {
  audioEnv?: AudioEnv;
  random?: () => number;
}

const ICON =
  '<svg viewBox="0 0 32 32" aria-hidden="true">' +
  '<circle class="odd-icon-a" cx="8" cy="20" r="5"/>' +
  '<circle class="odd-icon-a" cx="16" cy="20" r="5"/>' +
  '<circle class="odd-icon-b" cx="25" cy="11" r="5"/></svg>';

function button(className: string, text: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = className;
  b.textContent = text;
  return b;
}

/** "rain and play", or "rain, play and day". */
function list(words: string[]): string {
  return words.length < 2
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export function attachOddOneOut(
  view: PlantView,
  plant: Plant,
  others: Plant[],
  opts: OddOptions = {},
): { destroy(): void } {
  const env = opts.audioEnv ?? browserEnv();
  const next = oddRounds(plant, others, opts.random);

  const open = button("odd-leaf", "");
  open.innerHTML = `${ICON}<span>Odd one out</span>`;
  view.stage.append(open);

  const panel = document.createElement("section");
  panel.className = "odd-panel";
  panel.setAttribute("aria-label", "Odd one out");
  panel.hidden = true;

  const promptRow = document.createElement("div");
  promptRow.className = "odd-prompt-row";
  const prompt = document.createElement("p");
  prompt.className = "odd-prompt";
  const listen = button("odd-listen", "");
  listen.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="odd-listen-cone" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path class="odd-listen-wave" d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11"/></svg><span>Listen again</span>';
  promptRow.append(prompt, listen);
  const cards = document.createElement("div");
  cards.className = "odd-cards";
  const message = document.createElement("p");
  message.className = "odd-message";
  message.setAttribute("aria-live", "polite");
  const actions = document.createElement("div");
  actions.className = "odd-actions";
  const nextBtn = button("odd-next", "Next words");
  const done = button("odd-done", "Done");
  actions.append(nextBtn, done);
  panel.append(promptRow, cards, message, actions);
  view.element.append(panel);

  let round: OddRound | null = null;
  let answered = false;
  let choices: HTMLButtonElement[] = [];
  let promptSpans: HTMLElement[] = [];

  // The spoken question and its word timings. The timings are loaded now,
  // because narration has to start inside the tap, with nothing to wait for.
  const narrator = createNarrator();
  const promptText = oddPromptText(plant);
  const promptBase = promptUrl(env.baseUrl, env.voice, `odd-${plant.id}`);
  let timings: PromptTimings | null = null;
  fetch(`${promptBase}.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((t: PromptTimings | null) => {
      if (t && t.text === promptText) timings = t;
    })
    .catch(() => {});

  function narrate() {
    if (!round) return;
    const steps: NarrationStep[] = [];
    if (timings) {
      steps.push({
        src: `${promptBase}.mp3`,
        words: timings.words,
        onWord: (i) => promptSpans.forEach((s, j) => s.classList.toggle("is-reading", j === i)),
      });
    }
    round.items.forEach((item, i) => {
      steps.push({
        src: clipUrl(env.baseUrl, env.voice, wordOf(item).word),
        onStart: () => choices[i]?.classList.add("is-reading"),
        onEnd: () => choices[i]?.classList.remove("is-reading"),
      });
    });
    panel.classList.add("is-narrating");
    narrator.play(steps).finally(() => {
      if (!narrator.playing) panel.classList.remove("is-narrating");
    });
  }

  function quiet() {
    narrator.stop();
    panel.classList.remove("is-narrating");
  }

  function show(r: OddRound) {
    round = r;
    answered = false;
    const example = exampleWord(plant);
    promptSpans = promptWords(promptText).map((w) => {
      const span = document.createElement(w.replace(/\W/g, "") === example ? "strong" : "span");
      span.className = "odd-prompt-word";
      span.textContent = w;
      return span;
    });
    prompt.replaceChildren(...promptSpans.flatMap((s, i) => (i ? [document.createTextNode(" "), s] : [s])));
    message.textContent = "";
    nextBtn.hidden = true;
    panel.dataset.odd = wordOf(r.items[r.odd]).word;
    choices = [];
    cards.replaceChildren(
      ...r.items.map((item, i) => {
        const word = wordOf(item);
        const card = document.createElement("div");
        card.className = "odd-card";
        const choose = button("odd-word", word.word);
        choose.addEventListener("click", () => {
          quiet();
          answer(i);
        });
        choices.push(choose);
        const hear = button("odd-hear", "Hear it");
        hear.setAttribute("aria-label", `Hear ${word.word}`);
        hear.hidden = true;
        prepareWord(word.word, env).then((speaker) => {
          if (round !== r || speaker.kind === "none") return;
          hear.addEventListener("click", () => {
            quiet();
            speaker.play();
          });
          hear.hidden = false;
        });
        const sound = document.createElement("span");
        sound.className = "odd-sound";
        card.append(choose, sound, hear);
        return card;
      }),
    );
  }

  function answer(chosen: number) {
    if (!round || answered) return;
    answered = true;
    const r = round;
    r.items.forEach((item, i) => {
      const word = wordOf(item);
      const choose = choices[i];
      choose.replaceChildren(renderBeads(word));
      choose.setAttribute("aria-label", word.word);
      choose.classList.add("has-beads");
      choose.classList.toggle("is-chosen", i === chosen);
      choose.classList.toggle("is-odd", i === r.odd);
      choose.disabled = true;
      const sound =
        choose.parentElement!.querySelector<HTMLElement>(".odd-sound")!;
      sound.textContent = item.plant.phoneme;
    });
    const odd = r.items[r.odd];
    const same = r.items
      .filter((_, i) => i !== r.odd)
      .map((it) => wordOf(it).word);
    message.textContent =
      `${wordOf(odd).word} has the ${odd.plant.phoneme} sound. ` +
      `${list(same)} have the ${plant.phoneme} sound.`;
    nextBtn.hidden = false;
    nextBtn.focus({ preventScroll: true });
  }

  function start() {
    view.closeBranch();
    view.element.classList.add("is-odd");
    panel.hidden = false;
    document.addEventListener("keydown", onKey, true);
    show(next());
    narrate();
    choices[0]?.focus({ preventScroll: true });
  }

  function stop() {
    quiet();
    view.element.classList.remove("is-odd");
    document.removeEventListener("keydown", onKey, true);
    panel.hidden = true;
    round = null;
    open.focus({ preventScroll: true });
  }

  // Escape leaves the activity (an open word card handles its own Escape first).
  function onKey(e: KeyboardEvent) {
    if (e.key !== "Escape" || document.querySelector(".card-backdrop")) return;
    e.preventDefault();
    e.stopPropagation();
    stop();
  }

  open.addEventListener("click", start);
  done.addEventListener("click", stop);
  listen.addEventListener("click", narrate);
  nextBtn.addEventListener("click", () => {
    show(next());
    narrate();
    choices[0]?.focus({ preventScroll: true });
  });

  return {
    destroy() {
      quiet();
      document.removeEventListener("keydown", onKey, true);
      open.remove();
      panel.remove();
    },
  };
}
