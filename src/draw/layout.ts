/**
 * Plant geometry. Pure: no DOM, so it can be tested.
 *
 * The world is 1000 x 1000 units, y pointing down. The stem rises from the
 * soil; branches fan out across the top in data order, left to right. Each
 * branch ends in a tip. When a branch opens, its flowers sit on a ring
 * around the tip, leaving a gap on the stem side so the branch shows through.
 *
 * Works for any number of branches (1 to 7) and flowers (1 to 8), so new
 * plants need no layout code.
 */

export interface Point {
  x: number;
  y: number;
}

export interface BranchLayout {
  root: Point;
  tip: Point;
  /** Control points of the cubic curve from root to tip. */
  c1: Point;
  c2: Point;
  /** Unit vector pointing out from the stem towards the tip. */
  dir: Point;
  /** Where the spelling tag sits, on the branch just short of the tip. */
  tag: Point;
  flowers: Point[];
}

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PlantLayout {
  soilY: number;
  /** The part of the world the closed plant actually uses, for the camera. */
  bounds: Bounds;
  stemBase: Point;
  stemTop: Point;
  branches: BranchLayout[];
}

export const WORLD = 1000;
export const SOIL_Y = 900;
export const FLOWER_RING = 210;
/** Angle between neighbouring flowers on the ring. */
export const FLOWER_STEP_DEG = 34;
/** Hit area of a flower, in world units. */
export const FLOWER_HIT = 96;
/** Hit area of a spelling tag, in world units. */
export const TAG_W = 140;
export const TAG_H = 104;
/** When a branch is open, the camera fits this many world units into the shorter side of the screen. */
export const OPEN_VIEW = 660;

const CENTRE: Point = { x: 500, y: 540 };
const REACH = 360;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Branch angles in degrees, counter-clockwise from pointing right, spread left to right. */
export function branchAngles(count: number): number[] {
  if (count === 1) return [90];
  const left = 165;
  const right = 15;
  return Array.from(
    { length: count },
    (_, i) => left - ((left - right) * i) / (count - 1),
  );
}

/** Flower centres on a ring around the tip, centred on the outward direction. */
export function flowerRing(
  tip: Point,
  outwardDeg: number,
  count: number,
): Point[] {
  const span = (count - 1) * FLOWER_STEP_DEG;
  return Array.from({ length: count }, (_, i) => {
    // Sweep clockwise on screen (left to right across the top of the ring).
    const a = rad(outwardDeg + span / 2 - i * FLOWER_STEP_DEG);
    return {
      x: tip.x + FLOWER_RING * Math.cos(a),
      y: tip.y - FLOWER_RING * Math.sin(a),
    };
  });
}

export function layoutPlant(flowerCounts: number[]): PlantLayout {
  const stemBase = { x: CENTRE.x, y: SOIL_Y };
  const angles = branchAngles(flowerCounts.length);

  const branches = angles.map((deg, i): BranchLayout => {
    const a = rad(deg);
    const dir = { x: Math.cos(a), y: -Math.sin(a) };
    // Low branches leave the stem low; the top branch leaves at the top.
    const root = { x: CENTRE.x, y: 770 - 250 * Math.sin(a) };
    const tip = { x: CENTRE.x + REACH * dir.x, y: CENTRE.y + REACH * dir.y };
    // Rise out of the stem, then arc over to the tip.
    const c1 = { x: root.x + (tip.x - root.x) * 0.15, y: root.y - 90 };
    const c2 = {
      x: root.x + (tip.x - root.x) * 0.7,
      y: tip.y - 30 * Math.abs(dir.x),
    };
    const along = (d: number) => ({
      x: tip.x - dir.x * d,
      y: tip.y - dir.y * d,
    });
    return {
      root,
      tip,
      c1,
      c2,
      dir,
      // Crowded plants stagger their tags so neighbours never touch.
      tag: along(flowerCounts.length > 5 && i % 2 === 0 ? 180 : 70),
      flowers: flowerRing(tip, deg, flowerCounts[i]),
    };
  });

  const stemTop = branches.reduce(
    (top, b) => (b.root.y < top.y ? b.root : top),
    stemBase,
  );
  const xs = branches.flatMap((b) => [b.tip.x - 45, b.tip.x + 45, b.tag.x - TAG_W / 2, b.tag.x + TAG_W / 2]);
  const ys = branches.flatMap((b) => [b.tip.y - 45, b.tag.y - TAG_H / 2]);
  const bounds = {
    left: Math.min(...xs, CENTRE.x - 200),
    right: Math.max(...xs, CENTRE.x + 200),
    top: Math.min(...ys),
    bottom: SOIL_Y + 40,
  };
  return { soilY: SOIL_Y, bounds, stemBase, stemTop, branches };
}

/** Point on the cubic Bezier at t (0..1). */
export function bezierPoint(
  p0: Point,
  c1: Point,
  c2: Point,
  p3: Point,
  t: number,
): Point {
  const u = 1 - t;
  return {
    x:
      u * u * u * p0.x +
      3 * u * u * t * c1.x +
      3 * u * t * t * c2.x +
      t * t * t * p3.x,
    y:
      u * u * u * p0.y +
      3 * u * u * t * c1.y +
      3 * u * t * t * c2.y +
      t * t * t * p3.y,
  };
}

export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y);

export type LabelAlign = 'start' | 'middle' | 'end';

export interface FlowerLabel {
  /** Anchor point of the text, in world units. */
  x: number;
  y: number;
  align: LabelAlign;
  /** Rough box around the text, for overlap checks. */
  box: { left: number; top: number; right: number; bottom: number };
}

export const LABEL_SIZE = 34;
/** Rough width of one letter at LABEL_SIZE in the serif face. */
const LETTER_W = LABEL_SIZE * 0.55;

/**
 * Put a flower's word outside the ring, pointing away from the tip:
 * to the left of flowers on the left, right of those on the right,
 * above or below the rest. Labels never sit between two flowers.
 */
export function flowerLabel(tip: Point, flowerAt: Point, word: string): FlowerLabel {
  const dx = flowerAt.x - tip.x;
  const dy = flowerAt.y - tip.y;
  const len = Math.hypot(dx, dy) || 1;
  const rx = dx / len;
  const ry = dy / len;
  const gap = FLOWER_HIT / 2 + 6;
  const width = word.length * LETTER_W;
  const height = LABEL_SIZE * 1.1;

  let align: LabelAlign;
  let x: number;
  let y: number;
  if (rx < -0.55 || rx > 0.55) {
    align = rx < 0 ? 'end' : 'start';
    x = flowerAt.x + Math.sign(rx) * gap;
    y = flowerAt.y + ry * gap * 0.6;
  } else {
    align = 'middle';
    x = flowerAt.x + rx * gap * 0.6;
    y = flowerAt.y + Math.sign(ry || 1) * (gap + height / 2);
  }
  const left = align === 'end' ? x - width : align === 'start' ? x : x - width / 2;
  return { x, y, align, box: { left, top: y - height / 2, right: left + width, bottom: y + height / 2 } };
}

/** Everything the camera must show when a branch is open: tip, tag, flowers and their words. */
export function openBounds(b: BranchLayout, words: string[]): Bounds {
  const boxes: Bounds[] = [
    { left: b.tag.x - TAG_W / 2, right: b.tag.x + TAG_W / 2, top: b.tag.y - TAG_H / 2, bottom: b.tag.y + TAG_H / 2 },
    { left: b.tip.x, right: b.tip.x, top: b.tip.y, bottom: b.tip.y },
  ];
  b.flowers.forEach((p, n) => {
    const h = FLOWER_HIT / 2;
    boxes.push({ left: p.x - h, right: p.x + h, top: p.y - h, bottom: p.y + h });
    boxes.push(flowerLabel(b.tip, p, words[n] ?? '').box);
  });
  return {
    left: Math.min(...boxes.map((x) => x.left)),
    right: Math.max(...boxes.map((x) => x.right)),
    top: Math.min(...boxes.map((x) => x.top)),
    bottom: Math.max(...boxes.map((x) => x.bottom)),
  };
}
