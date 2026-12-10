/**
 * Plays a list of recorded clips one after another, reporting which word is
 * being spoken so the screen can highlight it.
 *
 * One audio element is reused for every clip: iPads only let a page play
 * sound after a tap, and an element that has played once after a tap may
 * keep playing new clips. So play() must be called from a tap handler; it
 * starts the first clip before doing anything that waits.
 *
 * A clip that fails to load is skipped. stop() ends everything at once.
 */
import { wordAt, type WordTiming } from "./narration.ts";

export interface NarrationStep {
  src: string;
  /** Word timings for this clip, to highlight words as they are spoken. */
  words?: WordTiming[];
  /** Called with the index of the word being spoken, or -1 for none. */
  onWord?(index: number): void;
  onStart?(): void;
  onEnd?(): void;
}

export interface Narrator {
  play(steps: NarrationStep[]): Promise<void>;
  stop(): void;
  readonly playing: boolean;
}

/** Pause between clips, in ms: long enough to hear each word apart. */
const GAP_MS = 350;

export function createNarrator(
  makeAudio: () => HTMLAudioElement = () => new Audio(),
): Narrator {
  let audio: HTMLAudioElement | null = null;
  let run = 0;
  let frame = 0;
  let current: NarrationStep | null = null;
  let finishStep: (() => void) | null = null;
  let playing = false;

  function endStep() {
    cancelAnimationFrame(frame);
    const step = current;
    current = null;
    step?.onWord?.(-1);
    step?.onEnd?.();
  }

  function stop() {
    run++;
    playing = false;
    audio?.pause();
    endStep();
    finishStep?.();
    finishStep = null;
  }

  async function play(steps: NarrationStep[]) {
    stop();
    const id = run;
    audio ??= makeAudio();
    const el = audio;
    playing = true;
    for (const [i, step] of steps.entries()) {
      if (id !== run) return;
      if (i > 0) {
        await new Promise<void>((r) => {
          finishStep = r;
          setTimeout(r, GAP_MS);
        });
        if (id !== run) return;
      }
      current = step;
      step.onStart?.();
      const done = new Promise<void>((r) => {
        finishStep = r;
        el.onended = () => r();
        el.onerror = () => r();
      });
      el.src = step.src;
      try {
        // The first call runs inside the tap, before any await above.
        await el.play();
      } catch {
        finishStep?.();
      }
      const tick = () => {
        if (step.words && current === step)
          step.onWord?.(wordAt(step.words, el.currentTime));
        frame = requestAnimationFrame(tick);
      };
      tick();
      await done;
      if (id !== run) return;
      endStep();
    }
    if (id === run) playing = false;
  }

  return {
    play,
    stop,
    get playing() {
      return playing;
    },
  };
}
