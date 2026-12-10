/**
 * "For teachers": a quiet button in the garden's bottom-right corner that
 * opens a short guide for the adult. It lives on the garden page only, so it
 * is out of the way once a child is inside a plant.
 *
 * The list of grown plants and their spellings comes from the data, so the
 * guide stays right as plants are added.
 */
import type { Plant } from "./data/types.ts";
import { displayGrapheme } from "./data/types.ts";

export interface TeachersView {
  element: HTMLElement;
  destroy(): void;
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

function grownList(plants: Plant[]): string {
  const grown = plants.filter((p) => p.status === "ready" && p.branches.length);
  const growing = plants.filter((p) => !grown.includes(p));
  const items = grown
    .map((p) => {
      const spellings = p.branches
        .map((b) => `<b>${esc(displayGrapheme(b.grapheme))}</b>`)
        .join(", ");
      return `<li><b>${esc(p.phoneme)}</b>: ${spellings}</li>`;
    })
    .join("");
  const soon = growing.length
    ? `<p>Still growing: ${growing.map((p) => `${esc(p.phoneme)} (${esc(p.label)})`).join(", ")}.</p>`
    : "";
  return `<ul class="teachers-plants">${items}</ul>${soon}`;
}

export function mountTeachers(plants: Plant[]): TeachersView {
  const element = document.createElement("div");
  element.className = "teachers";

  const open = document.createElement("button");
  open.type = "button";
  open.className = "teachers-open";
  open.textContent = "For teachers";
  open.setAttribute("aria-haspopup", "dialog");

  const dialog = document.createElement("dialog");
  dialog.className = "teachers-dialog";
  dialog.setAttribute("aria-labelledby", "teachers-title");
  dialog.innerHTML = `<div class="teachers-sheet">
    <button type="button" class="card-close teachers-close" aria-label="Close">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
    </button>
    <h2 id="teachers-title">For teachers</h2>
    <p class="teachers-lede">Sound Garden teaches one idea from Phase 5: <em>the same sound can be spelled in different ways.</em></p>

    <h3>How it works</h3>
    <ul>
      <li>Each <b>plant</b> is one vowel sound.</li>
      <li>Each <b>branch</b> is one way to spell it.</li>
      <li>Each <b>flower</b> is an example word. Tap it to see the word split into sounds, with the spelling picked out, and to hear it.</li>
    </ul>

    <h3>Sounds in the garden</h3>
    ${grownList(plants)}

    <h3>Two activities</h3>
    <ul>
      <li><b>Which branch?</b> A word appears and is read aloud. The child drags it to the branch with its spelling. Ten right answers fill a round.</li>
      <li><b>Odd one out.</b> Three words are read aloud. Two share the plant's sound. The child picks the one that doesn't.</li>
    </ul>
    <p>Both read every question and word aloud and light each word up as it's read, so children who aren't reading yet can play alone.</p>

    <h3>Ways to use it</h3>
    <ul>
      <li><b>Whole class</b> on the board: open a plant, read along one branch, and ask what the words share.</li>
      <li><b>Small group or one-to-one</b> on a tablet, for about five minutes.</li>
      <li><b>At home</b>, alongside the sounds taught in class that week.</li>
    </ul>

    <h3>Good to know</h3>
    <ul>
      <li>The app never says a sound on its own. It says "the sound you hear in rain" and leaves pure sounds to you, so they match how your scheme teaches them.</li>
      <li>Words are spoken in a British voice. For a male voice, add <code>?voice=george</code> to the web address once. The tablet remembers it; <code>?voice=lily</code> switches back.</li>
      <li>After one visit on Wi-Fi it works offline. On an iPad, use Share, then Add to Home Screen.</li>
      <li>No accounts and no ads. Nothing about the child is collected or sent anywhere.</li>
    </ul>
  </div>`;

  element.append(open, dialog);

  const close = () => dialog.close();
  open.addEventListener("click", () => dialog.showModal());
  dialog.querySelector(".teachers-close")!.addEventListener("click", close);
  // A tap on the dim area outside the sheet closes it.
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) close();
  });

  return {
    element,
    destroy() {
      if (dialog.open) dialog.close();
      element.remove();
    },
  };
}
