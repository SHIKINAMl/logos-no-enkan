// 外形16種類。はじめの言葉だけで決まる
import DATA from '../data/circle.json' with { type: 'json' };
import { TAU, outlineKind, type Reader } from './params.ts';
import { CENTER, around, joined, polar, type Pen, type Point, type Segment } from './shapes.ts';
import { rune, signOf } from './rune.ts';

const C = DATA.outline;
const MIDDLE: Point = [CENTER, CENTER];

interface Traits {
  /** 花弁や歯の数のもと */
  lobes: number;
  /** 0〜1。部品の大きさ */
  scale: number;
  /** 0〜1。形ごとの細部 */
  tweak: number;
  /** 輪郭の揺れ */
  wobble(t: number): number;
}
type Draw = (pen: Pen, r: Reader, k: Traits) => void;

const ring: Draw = (pen, r, { scale }) => {
  pen.circle(MIDDLE, 187, 'ink', 2);
  for (let i = 0; i < r.pick(C.ringCount); i++) pen.circle(MIDDLE, 178 - i * (7 + scale * 6), 'ink', 0.8, i % 2 ? { dash: [2 + scale * 8, 4] } : {});
};
const polygons: Draw = (pen, r, { lobes }) => {
  const n = r.pick(C.polygonCount);
  for (let i = 0; i < n; i++) pen.polygon(around(188 - i * 2, lobes, ((i * Math.PI) / lobes) * (n === 3 ? 2 / 3 : 1)), 'ink', i ? 0.8 : 2);
};
const petals: Draw = (pen, _, { lobes, scale, tweak, wobble }) => {
  for (const inset of [0, 6]) pen.loop((t) => 153 - inset + wobble(t) + (24 + scale * 10) * Math.abs(Math.sin((lobes * t) / 2)) ** (0.6 + tweak), 'ink', inset ? 0.8 : 1.8);
};
const crescent: Draw = (pen, r, { scale }) => {
  pen.circle(MIDDLE, 188, 'ink', 1.8);
  const o = 13 + scale * 2.5, n = r.pick(C.crescentDots);
  pen.circle([CENTER + o, CENTER - o], 188 - o * 1.42, 'ink', 1.2);
  for (let i = 0; i < n; i++) pen.circle(polar(166, Math.PI * (1.02 + (0.46 * i) / (n - 1))), 3 + r.uni(C.crescentDotSize + (i % 6)) * 5, 'ink', 1);
};
const gear: Draw = (pen, r, { lobes, scale, tweak }) => {
  const n = lobes * r.pick(C.teeth);
  pen.loop((t) => 169 + (6 + scale * 8) * Math.max(-1, Math.min(1, (1.5 + tweak * 5) * Math.sin(n * t))), 'ink', 1.8);
  pen.circle(MIDDLE, 153, 'ink', 0.7);
};
const talisman: Draw = (pen, { v }, { tweak }) => {
  for (const o of [0, 8]) pen.rect([62 + o, 4 + o], [276 - 2 * o, 392 - 2 * o], tweak > 0.6 ? 18 - o : 0, 'ink', o ? 0.8 : 2);
  const letters: Segment[] = [];
  for (let i = 0; i < 8; i++) for (const y of [34, 366]) {
    const varied = v.map((x, j) => x * signOf(i + (y > 99 ? 9 : 1), j) + x * 0.5);
    letters.push(...rune(varied, [92 + i * 31, y], 12, 0));
  }
  pen.path(letters, 'ink', 1.5);
};
const satellites: Draw = (pen, r, { lobes, scale }) => {
  pen.circle(MIDDLE, 150, 'ink', 1.8);
  const size = 12 + scale * 7, kind = r.pick(C.satellite);
  for (let i = 0; i < lobes; i++) {
    const t = (i / lobes) * TAU, at = polar(168, t);
    pen.circle(at, size, 'ink', 1.4, { fill: 'bg' });
    if (kind === 0) pen.circle(at, size * 0.5, 'ink', 0.8);
    else if (kind === 1) pen.dot(at, size * 0.4, 'ink');
    else {
      const n = kind + 1;
      pen.polygon(Array.from({ length: n }, (_, j): Point => {
        const e = (j / n) * TAU + t;
        return [at[0] + size * 0.75 * Math.sin(e), at[1] - size * 0.75 * Math.cos(e)];
      }), 'ink', 0.9);
    }
  }
};
const flames: Draw = (pen, r, { lobes, tweak, wobble }) => {
  const n = lobes * (r.uni(C.flameSplit) > 0.5 ? 3 : 2);
  for (const inner of [false, true]) pen.loop((t) => {
    const x = ((n * t) / TAU + (inner ? 0.5 : 0)) % 1;
    return 150 + (inner ? 20 : 36) * (1 - x) ** (0.8 + tweak * 1.8) + (inner ? 0 : wobble(t) * 0.5);
  }, 'ink', inner ? 0.8 : 1.7);
};
const square: Draw = (pen, r, { scale, tweak }) => {
  for (let i = 0; i < r.pick(C.squareCount); i++) pen.rect([48 + i * 5, 48 + i * 5], [304 - i * 10, 304 - i * 10], tweak * 24, 'ink', i ? 0.8 : 2);
  for (const at of [[62, 62], [338, 62], [62, 338], [338, 338]] as Point[]) {
    pen.circle(at, 16 + scale * 6, 'ink', 1.4, { fill: 'bg' });
    pen.circle(at, 6 + scale * 5, 'ink', 0.8);
  }
};
const braid: Draw = (pen, r, { lobes, scale }) => {
  const n = lobes * r.pick(C.braidWaves), strands = r.pick(C.braidStrands);
  for (let i = 0; i < strands; i++) pen.loop((t) => 168 + (6 + scale * 9) * Math.sin(n * t + (i * TAU) / strands), 'ink', i ? 1 : 1.6);
};
const chain: Draw = (pen, _, { lobes, scale }) => {
  around(168, lobes * 3).forEach((at, i) => pen.circle(at, i % 2 ? 17 : 12 + scale * 4, 'ink', 1.3));
};
const feathers: Draw = (pen, r, { lobes, tweak }) => {
  const n = lobes * r.pick(C.feathers), w = 0.05 + tweak * 0.22, segments: Segment[] = [];
  pen.circle(MIDDLE, 150, 'ink', 1.4);
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU;
    segments.push(['M', polar(150, t)], ['Q', polar(162, t + w * 0.3), polar(170 + 18 * Math.abs(Math.cos((lobes * t) / 2)), t + w)]);
  }
  pen.path(segments, 'ink', 1.1);
};
const vortex: Draw = (pen, r, { lobes, tweak }) => {
  const n = lobes + r.pick(C.vortexArms), w = 0.35 + tweak * 0.9, segments: Segment[] = [];
  pen.circle(MIDDLE, 149, 'ink', 1.4);
  for (let i = 0; i < n; i++) segments.push(...joined(Array.from({ length: 25 }, (_, j) => polar(149 + (40 * j) / 24, (i / n) * TAU + w * Math.sqrt(j / 24)))));
  pen.path(segments, 'ink', 1.6);
};
const star: Draw = (pen, _, { lobes, tweak }) => {
  const n = lobes + 2;
  for (const o of [0, 1]) {
    const turn = o && tweak > 0.5 ? Math.PI / n : 0;
    const points = Array.from({ length: n * 2 }, (_, i) => polar(i % 2 ? 151 : 190 - o * 14, (i * Math.PI) / n + turn));
    pen.path([...joined(points), ['Z']], 'ink', o ? 0.8 : 1.8);
  }
};
const gates: Draw = (pen, r, { scale }) => {
  pen.circle(MIDDLE, 151, 'ink', 1.8);
  const n = r.pick(C.gates), w = 0.13 + scale * 0.1;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU;
    pen.path([['M', polar(151, t - w)], ['L', polar(178, t - w)], ['Q', polar(200, t), polar(178, t + w)], ['L', polar(151, t + w)]], 'ink', 1.5);
    pen.path([-0.5, 0.5].flatMap((side) => joined([polar(151, t + w * side), polar(174, t + w * side)])), 'ink', 0.8);
  }
};
const thorns: Draw = (pen, r, { lobes, scale }) => {
  const stem = (t: number) => 164 + 5 * Math.sin(lobes * t), n = lobes * r.pick(C.thorns);
  pen.loop(stem, 'ink', 1.8);
  pen.path(Array.from({ length: n }, (_, i) => {
    const t = (i / n) * TAU, b = stem(t), out = i % 2 ? 1 : -1;
    return joined([polar(b, t - 0.045), polar(b + out * (9 + scale * 10), t + 0.03), polar(b, t + 0.045)]);
  }).flat(), 'ink', 1.2);
};

/** 並びは data/circle.json の outline.names と同じ */
const OUTLINES: Draw[] = [ring, polygons, petals, crescent, gear, talisman, satellites, flames, square, braid, chain, feathers, vortex, star, gates, thorns];
const TRIMMED = new Set([ring, polygons, petals, gear, flames]);
/** 外形が札のとき、内側の部品を縮めて枠に収める */
export const innerScale = (r: Reader) => (OUTLINES[outlineKind(r)] === talisman ? 0.84 : 1);

/** 外形の内側に並ぶ小さな飾り */
function trim(pen: Pen, r: Reader, lobes: number) {
  const kind = r.pick(C.trim), n = lobes * r.pick(C.trimCount);
  if (kind === 0) return;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU + Math.PI / n;
    if (kind === 1) pen.circle(polar(159, t), 2.6, 'ink', 1);
    else if (kind === 2) pen.dot(polar(159, t), 2.2, 'ink');
    else if (kind === 3) pen.path(joined([polar(151, t), polar(163, t)]), 'ink', 1);
    else {
      const tooth = joined([polar(151, t - 0.045), polar(kind === 5 ? 164 : 160, t), polar(151, t + 0.045)]);
      pen.path(kind === 5 ? [...tooth, ['Z']] : tooth, 'ink', 1);
    }
  }
}

export function outline(pen: Pen, r: Reader) {
  const lobes = r.pick(C.lobes), draw = OUTLINES[outlineKind(r)]!;
  draw(pen, r, {
    lobes, scale: r.uni(C.scale), tweak: r.uni(C.tweak),
    wobble(t) {
      let s = 0;
      for (let i = 0; i < 4; i++) s += r.z(C.wobble + i) * Math.cos(lobes * (i + 1) * t);
      return 3 * Math.tanh(s / 2);
    },
  });
  if (TRIMMED.has(draw)) trim(pen, r, lobes);
}
