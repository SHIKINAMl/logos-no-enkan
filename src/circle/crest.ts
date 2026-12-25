// 中央の紋6種類。4語を足した結果で決まる
import DATA from '../data/circle.json' with { type: 'json' };
import { TAU, type Reader } from './params.ts';
import { CENTER, around, joined, polar, type Pen, type Point, type Segment } from './shapes.ts';

const C = DATA.crest;
const MIDDLE: Point = [CENTER, CENTER];
type Draw = (pen: Pen, r: Reader, fold: number) => void;

const waves: Draw = (pen, r, fold) => {
  for (let layer = 0; layer < r.pick(C.waveLayers); layer++) pen.loop((t) => {
    let w = 0;
    for (let i = 0; i < 5; i++) {
      const j = C.waves + layer * 10 + i * 2, a = fold * (i + 1) * t;
      w += r.z(j) * Math.cos(a) + r.z(j + 1) * Math.sin(a);
    }
    return 16 + layer * 11 + 8 * Math.tanh(w / 2.8);
  }, 'main', 1.3);
};
const orbit: Draw = (pen, r) => {
  const a = r.pick(C.orbitInner), b = a + 1 + 2 * r.pick(C.orbitOuter), reach = 0.4 + r.uni(C.orbitReach) * 0.9, samples = 1400;
  for (const size of [1, 0.55]) {
    const radius = (52 * size) / (1 + reach);
    pen.path(joined(Array.from({ length: samples + 1 }, (_, i): Point => {
      const t = (i / samples) * TAU * a, e = (b / a) * t;
      return [CENTER + (Math.cos(t) + reach * Math.cos(e)) * radius, CENTER + (Math.sin(t) - reach * Math.sin(e)) * radius];
    })), 'main', size === 1 ? 1.1 : 0.8);
  }
};
const stack: Draw = (pen, r) => {
  const sides = r.pick(C.stackSides), twist = (r.uni(C.stackTwist) - 0.5) * 0.7, shrink = 0.8 + 0.08 * r.uni(C.stackShrink);
  for (let i = 0; i < r.pick(C.stackCount); i++) pen.polygon(around(54 * shrink ** i, sides, i * twist), 'main', 1.1);
};
const flower: Draw = (pen, r, fold) => {
  for (let layer = 0; layer < r.pick(C.flowerLayers); layer++) {
    const n = fold + r.pick({ ...C.petals, dim: C.petals.dim + layer }), radius = 54 - layer * 17;
    const half = ((0.25 + r.uni(C.petalWidth + layer) * 0.6) / n) * 3, segments: Segment[] = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * TAU + (layer * Math.PI) / n;
      segments.push(['M', MIDDLE], ['Q', polar(radius * 0.62, t - half), polar(radius, t)], ['Q', polar(radius * 0.62, t + half), MIDDLE]);
    }
    pen.path(segments, 'main', 1.2);
  }
};
const dots: Draw = (pen, r, fold) => {
  const { from, count } = C.dotSize;
  for (let layer = 0; layer < 5; layer++) {
    const n = fold + 2 + r.pick({ ...C.dots, dim: C.dots.dim + layer }) * (layer > 1 ? 2 : 1);
    around(10 + layer * 11, n, (r.uni(C.dotTurn + layer) * TAU) / n).forEach((at, i) => {
      const size = 1 + 3.6 * r.uni(from + ((layer * 3 + i) % count));
      if (r.z(C.dotFill + layer) > 0) pen.dot(at, size, 'main');
      else pen.circle(at, size, 'main', 1);
    });
  }
};
const spiral: Draw = (pen, r) => {
  const n = r.pick(C.spiralArms), twist = 1.2 + r.uni(C.spiralTwist) * 4.5, side = r.z(C.spiralSide) > 0 ? 1 : -1;
  const wave = 8 + 20 * r.uni(C.spiralWave), sway = 3 * r.uni(C.spiralSway);
  for (let i = 0; i < n; i++) pen.path(joined(Array.from({ length: 71 }, (_, j) => {
    const e = j / 70;
    return polar(5 + 50 * e + sway * Math.sin(e * wave), (i / n) * TAU + side * e * twist);
  })), 'main', 1.3);
  pen.circle(MIDDLE, 56, 'main', 0.6);
};

/** 並びは data/circle.json の crest.names と同じ */
const CRESTS = [waves, orbit, stack, flower, dots, spiral];

export const crest = (pen: Pen, r: Reader) => CRESTS[r.pick(C.kind)]!(pen, r, r.pick(C.fold));
