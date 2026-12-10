/**
 * Garden view: every plant in one bed. Ready plants are drawn full grown and
 * open on a tap. Growing plants are seedlings, marked "growing soon", and
 * are not interactive. Each plant's sound is written in the soil below it.
 *
 * Six plants sit in one row on wide screens and two rows of three on narrow
 * ones. Each slot draws its own stretch of soil, so neighbours join into
 * one continuous ground line.
 */
import type { Plant } from "./data/types.ts";
import { layoutPlant, SOIL_Y } from "./draw/layout.ts";
import { grownPlant, seedling, soil, svg } from "./draw/shapes.ts";

export interface GardenView {
  element: HTMLElement;
  /** The slot for a plant, so the zoom can start from it. */
  slot(id: string): HTMLElement | undefined;
  focus(id: string): void;
  destroy(): void;
}

export interface GardenOptions {
  onOpen(plant: Plant): void;
}

/**
 * Same scale for every slot, so a seedling looks small beside a grown plant.
 * The box ends exactly at the soil line (y 900) and the hatching below it
 * overflows, so soil lines in slots of different widths line up.
 */
const VIEWBOX = '70 110 860 790';

export function mountGarden(plants: Plant[], opts: GardenOptions): GardenView {
  const element = document.createElement("section");
  element.className = "garden";
  element.setAttribute("aria-labelledby", "garden-title");

  const head = document.createElement("header");
  head.className = "garden-head";
  head.innerHTML =
    '<h1 id="garden-title">Sound Garden</h1>' +
    "<p>The same sound can be spelled in different ways.</p>";

  const bed = document.createElement("ul");
  bed.className = "garden-bed";
  // On one row, ready plants get a wider slot than seedlings.
  bed.style.setProperty(
    "--cols",
    plants.map((p) => (p.status === "ready" ? "1.6fr" : "1fr")).join(" "),
  );

  const slots = new Map<string, HTMLElement>();

  for (const plant of plants) {
    const ready = plant.status === "ready" && plant.branches.length > 0;
    const layout = layoutPlant(plant.branches.map((b) => b.words.length));

    const drawing = svg(
      "svg",
      {
        viewBox: VIEWBOX,
        class: "garden-drawing",
        "aria-hidden": "true",
        preserveAspectRatio: "xMidYMax meet",
      },
      soil(layout),
      ready ? grownPlant(layout, plant.id) : seedling(500, SOIL_Y, plant.id),
    );

    const marker = document.createElement("span");
    marker.className = "garden-marker";
    const phoneme = document.createElement("span");
    phoneme.className = "garden-phoneme";
    phoneme.textContent = plant.phoneme;
    const label = document.createElement("span");
    label.className = "garden-label";
    label.textContent = plant.label;
    marker.append(phoneme, label);
    if (!ready) {
      const soon = document.createElement("span");
      soon.className = "garden-soon";
      soon.textContent = "growing soon";
      marker.append(soon);
    }

    const li = document.createElement("li");
    li.className = `garden-slot ${ready ? "is-ready" : "is-growing"}`;
    li.dataset.plant = plant.id;

    if (ready) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "garden-plant";
      button.setAttribute(
        "aria-label",
        `${plant.phoneme}, ${plant.label}. Open this plant.`,
      );
      button.append(drawing, marker);
      button.addEventListener("click", () => opts.onOpen(plant));
      li.append(button);
    } else {
      const still = document.createElement("div");
      still.className = "garden-plant";
      still.append(drawing, marker);
      li.append(still);
    }
    slots.set(plant.id, li);
    bed.append(li);
  }

  element.append(head, bed);

  return {
    element,
    slot: (id) => slots.get(id),
    focus(id) {
      slots
        .get(id)
        ?.querySelector<HTMLElement>("button")
        ?.focus({ preventScroll: true });
    },
    destroy: () => element.remove(),
  };
}
