import "./styles.css";
import { plants } from "./data/plants.ts";
import type { Plant } from "./data/types.ts";
import { mountGarden } from "./garden.ts";
import { mountPlant } from "./plant.ts";
import { attachOddOneOut } from "./oddone.ts";
import { attachSort } from "./sort.ts";
import { mountTeachers } from "./teachers.ts";

/*
 * Two views, garden and plant, with the URL hash as the route: "" is the
 * garden, "#ai" is the /ai/ plant. The browser's back button works, and a
 * plant can be linked to directly.
 *
 * Moving between them is a zoom: into a plant's slot on the way in, back
 * out of it on the way out.
 */

const app = document.getElementById("app")!;
const ZOOM = 3;
const ZOOM_MS = 650;

/** The plant last shown, so going back zooms out of its slot. */
let lastPlant: string | undefined;
let destroyCurrent: () => void = () => {};

const reducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

function readyPlant(id: string): Plant | undefined {
  return plants.find(
    (p) => p.id === id && p.status === "ready" && p.branches.length > 0,
  );
}

/** Transform that blows the garden up around one slot, centred on screen. */
function zoomedOnto(slot: HTMLElement, garden: HTMLElement): string {
  const g = garden.getBoundingClientRect();
  const s = slot.getBoundingClientRect();
  const cx = s.left - g.left + s.width / 2;
  const cy = s.top - g.top + s.height / 2;
  const tx = g.width / 2 - ZOOM * cx;
  const ty = g.height / 2 - ZOOM * cy;
  return `translate(${tx}px, ${ty}px) scale(${ZOOM})`;
}

function showGarden(returningFrom?: string) {
  destroyCurrent();
  document.title = "Sound Garden";
  const garden = mountGarden(plants, { onOpen: (plant) => enterPlant(plant) });
  const teachers = mountTeachers(plants);
  const credit = document.createElement("p");
  credit.className = "credit";
  credit.textContent = "Made by @mcval";
  garden.element.append(teachers.element, credit);
  app.append(garden.element);
  destroyCurrent = () => {
    teachers.destroy();
    garden.destroy();
  };

  const slot = returningFrom ? garden.slot(returningFrom) : undefined;
  if (slot && !reducedMotion()) {
    garden.element.style.transformOrigin = "0 0";
    garden.element.animate(
      [
        { transform: zoomedOnto(slot, garden.element), opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: ZOOM_MS, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
    );
  }
  if (returningFrom) garden.focus(returningFrom);
}

function showPlant(plant: Plant, entering: boolean) {
  destroyCurrent();
  lastPlant = plant.id;
  document.title = `${plant.phoneme} · Sound Garden`;

  const back = document.createElement("button");
  back.type = "button";
  back.className = "back";
  back.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5"/></svg><span>Garden</span>';
  back.setAttribute("aria-label", "Back to the garden");
  back.addEventListener("click", () => leavePlant(plant));

  const view = mountPlant(plant, {
    headerStart: back,
    onEscape: () => leavePlant(plant),
    entering: entering && !reducedMotion(),
  });
  const sort = attachSort(view, plant);
  // Odd one out needs another grown plant to take the odd word from.
  const others = plants.filter((p) => p.id !== plant.id && p.status === "ready");
  const odd = others.length ? attachOddOneOut(view, plant, others) : null;
  app.append(view.element);
  destroyCurrent = () => {
    odd?.destroy();
    sort.destroy();
    view.destroy();
  };
  if (entering) view.focusFirst();
}

function enterPlant(plant: Plant) {
  history.pushState({ fromGarden: true }, "", `#${plant.id}`);
  const garden = app.querySelector<HTMLElement>(".garden");
  const slot = garden?.querySelector<HTMLElement>(`[data-plant="${plant.id}"]`);
  if (!garden || !slot || reducedMotion()) {
    showPlant(plant, true);
    return;
  }
  garden.style.transformOrigin = "0 0";
  garden.style.pointerEvents = "none";
  const zoom = garden.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: zoomedOnto(slot, garden), opacity: 0 },
    ],
    {
      duration: ZOOM_MS,
      easing: "cubic-bezier(0.5, 0, 0.6, 1)",
      fill: "forwards",
    },
  );
  zoom.onfinish = () => showPlant(plant, true);
}

function leavePlant(plant: Plant) {
  if ((history.state as { fromGarden?: boolean } | null)?.fromGarden) {
    history.back(); // popstate shows the garden
    return;
  }
  history.replaceState(null, "", location.pathname + location.search);
  showGarden(plant.id);
}

function route(returningFrom?: string) {
  const plant = readyPlant(location.hash.slice(1));
  if (plant) showPlant(plant, false);
  else showGarden(returningFrom);
}

window.addEventListener("popstate", () => route(lastPlant));

route();

// Offline: save the site on the first visit (built site only, not the dev server).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {
      // Without it the site still works; it just needs a connection.
    });
  });
}
