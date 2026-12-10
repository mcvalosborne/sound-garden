/**
 * SVG generators for the plant: stem, branches, leaves, buds, flowers, soil.
 *
 * Shapes get a small, repeatable wobble from a seeded random number so the
 * line work looks drawn by hand but is the same on every visit.
 */
import {
  bezierPoint,
  type BranchLayout,
  type PlantLayout,
  type Point,
} from "./layout.ts";

export const SVG_NS = "http://www.w3.org/2000/svg";

/** Muted botanical colours, one per branch, in order. */
export const BRANCH_COLOURS = [
  "#c9958a",
  "#d2ab5f",
  "#9d92b5",
  "#7fa08f",
  "#c47f5a",
  "#8eaabb",
  "#b9a46c",
];

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  ...children: SVGElement[]
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  node.append(...children);
  return node;
}

/** Small seeded random number generator (mulberry32), so wobble is stable. */
export function seeded(seed: string): () => number {
  let h = 1779033703;
  for (let i = 0; i < seed.length; i++)
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n: number) => n.toFixed(1);
const pt = (p: Point) => `${f(p.x)} ${f(p.y)}`;

/** A leaf with its base at (0,0), pointing along +x, inside a positioned group. */
export function leaf(
  at: Point,
  angleDeg: number,
  length: number,
  rand: () => number,
): SVGGElement {
  const w = length * (0.3 + rand() * 0.08);
  const tipX = length;
  const shape = svg("path", {
    class: "leaf-blade",
    d:
      `M 0 0 C ${f(length * 0.25)} ${f(-w)}, ${f(length * 0.75)} ${f(-w * 0.9)}, ${f(tipX)} 0 ` +
      `C ${f(length * 0.7)} ${f(w * 0.85)}, ${f(length * 0.3)} ${f(w)}, 0 0 Z`,
  });
  const rib = svg("path", {
    class: "leaf-rib",
    d: `M 0 0 Q ${f(length * 0.5)} ${f(-w * 0.12)} ${f(length * 0.88)} 0`,
  });
  const sway = svg("g", { class: "leaf" }, shape, rib);
  sway.style.setProperty("--sway-delay", `${(rand() * -3).toFixed(2)}s`);
  return svg(
    "g",
    { transform: `translate(${pt(at)}) rotate(${f(angleDeg)})` },
    sway,
  );
}

export function stem(layout: PlantLayout): SVGGElement {
  const base = layout.stemBase;
  const top = layout.stemTop;
  // Tapered: wide at the soil, narrow at the top, with a gentle lean.
  const d =
    `M ${f(base.x - 10)} ${f(base.y + 4)} ` +
    `C ${f(base.x - 8)} ${f(base.y - 140)}, ${f(top.x - 12)} ${f(top.y + 160)}, ${f(top.x - 3)} ${f(top.y)} ` +
    `L ${f(top.x + 3)} ${f(top.y)} ` +
    `C ${f(top.x - 2)} ${f(top.y + 160)}, ${f(base.x + 10)} ${f(base.y - 140)}, ${f(base.x + 10)} ${f(base.y + 4)} Z`;
  const rand = seeded("stem");
  const g = svg("g", { class: "stem" }, svg("path", { class: "stem-body", d }));
  const span = base.y - top.y;
  [0.18, 0.4].forEach((t, i) => {
    const y = base.y - span * t;
    const side = i % 2 === 0 ? -1 : 1;
    g.append(
      leaf(
        { x: base.x + side * 4, y },
        side < 0 ? 200 + rand() * 10 : -20 - rand() * 10,
        74 + rand() * 14,
        rand,
      ),
    );
  });
  return g;
}

export function branchPath(b: BranchLayout): string {
  return `M ${pt(b.root)} C ${pt(b.c1)}, ${pt(b.c2)}, ${pt(b.tip)}`;
}

/** A closed bud at the tip, pointing outward. */
export function bud(b: BranchLayout, colour: string): SVGGElement {
  const angle = (Math.atan2(b.dir.y, b.dir.x) * 180) / Math.PI;
  const body = svg("path", {
    class: "bud-body",
    d: "M 0 0 C 6 -14, 24 -14, 36 0 C 24 14, 6 14, 0 0 Z",
    fill: colour,
  });
  const sepals = svg("path", {
    class: "bud-sepal",
    d: "M 0 0 C 6 -10, 12 -10, 16 -4 M 0 0 C 6 10, 12 10, 16 4",
  });
  return svg(
    "g",
    { class: "bud", transform: `translate(${pt(b.tip)}) rotate(${f(angle)})` },
    body,
    sepals,
  );
}

/** A five-petal flower centred on (0,0). */
export function flower(colour: string, seed: string, radius = 38): SVGGElement {
  const rand = seeded(seed);
  const g = svg("g", { class: "flower-head" });
  const start = rand() * 72;
  for (let i = 0; i < 5; i++) {
    const a = start + i * 72 + (rand() - 0.5) * 8;
    const r = radius * (0.92 + rand() * 0.14);
    const w = r * (0.42 + rand() * 0.08);
    g.append(
      svg("path", {
        class: "petal",
        fill: colour,
        transform: `rotate(${f(a)})`,
        d: `M 0 0 C ${f(w)} ${f(-r * 0.35)}, ${f(w * 0.9)} ${f(-r)}, 0 ${f(-r)} C ${f(-w * 0.9)} ${f(-r)}, ${f(-w)} ${f(-r * 0.35)}, 0 0 Z`,
      }),
    );
  }
  g.append(svg("circle", { class: "flower-eye", r: f(radius * 0.24) }));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rand();
    const d = radius * 0.1;
    g.append(
      svg("circle", {
        class: "flower-dot",
        cx: f(Math.cos(a) * d),
        cy: f(Math.sin(a) * d),
        r: "1.6",
      }),
    );
  }
  return g;
}

/** A thin flower stalk from the tip out to a flower, with a slight curve. */
export function pedicel(from: Point, to: Point, bend: number): SVGPathElement {
  const mx = (from.x + to.x) / 2 + (to.y - from.y) * bend;
  const my = (from.y + to.y) / 2 - (to.x - from.x) * bend;
  return svg("path", {
    class: "pedicel",
    pathLength: 1,
    d: `M ${pt(from)} Q ${f(mx)} ${f(my)} ${pt(to)}`,
  });
}

/** Leaves along a branch, alternating sides. */
export function branchLeaves(b: BranchLayout, seed: string): SVGGElement[] {
  const rand = seeded(seed);
  return [0.4, 0.68].map((t, i) => {
    const p = bezierPoint(b.root, b.c1, b.c2, b.tip, t);
    const q = bezierPoint(b.root, b.c1, b.c2, b.tip, t + 0.02);
    const along = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    const side = i % 2 === 0 ? -1 : 1;
    return leaf(p, along + side * (48 + rand() * 12), 48 + rand() * 12, rand);
  });
}

export function soil(layout: PlantLayout): SVGGElement {
  const rand = seeded("soil");
  const y = layout.soilY;
  let ground = `M 60 ${f(y)}`;
  for (let x = 100; x <= 940; x += 40)
    ground += ` L ${x} ${f(y + (rand() - 0.5) * 6)}`;
  const g = svg(
    "g",
    { class: "soil" },
    svg("path", { class: "soil-line", d: ground }),
  );
  // Hatching below the line, like an engraving.
  let hatch = "";
  for (let x = 90; x < 920; x += 14 + rand() * 10) {
    const top = y + 10 + rand() * 8;
    const len = 10 + rand() * 22 * (1 - Math.abs(x - 500) / 520);
    hatch += `M ${f(x)} ${f(top)} l ${f(-6 - rand() * 4)} ${f(len)} `;
  }
  g.append(svg("path", { class: "soil-hatch", d: hatch }));
  return g;
}

/**
 * A full-grown plant for the garden: the same drawing as the plant view,
 * with one open flower at each branch tip instead of a bud.
 */
export function grownPlant(layout: PlantLayout, seed: string): SVGGElement {
  const g = svg('g', { class: 'grown' }, stem(layout));
  layout.branches.forEach((b, i) => {
    const colour = BRANCH_COLOURS[i % BRANCH_COLOURS.length];
    g.append(
      svg('path', { class: 'branch-line', d: branchPath(b) }),
      ...branchLeaves(b, `${seed}-${i}`),
      svg('g', { transform: `translate(${pt(b.tip)})` }, flower(colour, `${seed}-tip-${i}`, 52)),
    );
  });
  return g;
}

/** A seedling: a short stem with two seed leaves, standing on the soil at x. */
export function seedling(x: number, soilY: number, seed: string): SVGGElement {
  const rand = seeded(seed);
  const height = 120 + rand() * 50;
  const lean = (rand() - 0.5) * 30;
  const top = { x: x + lean, y: soilY - height };
  const stalk = svg('path', {
    class: 'seedling-stem',
    d: `M ${f(x)} ${f(soilY + 2)} Q ${f(x + lean * 0.2)} ${f(soilY - height * 0.5)} ${pt(top)}`,
  });
  return svg(
    'g',
    { class: 'seedling' },
    stalk,
    leaf(top, 200 + rand() * 20, 70 + rand() * 16, rand),
    leaf(top, -20 - rand() * 20, 70 + rand() * 16, rand),
  );
}
