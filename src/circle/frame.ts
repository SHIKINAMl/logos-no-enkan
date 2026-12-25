// 陣の骨組み12種類。円の帯ではなく、交差し、伸び、枝分かれして陣の内側を横切る
import DATA from '../data/circle.json' with { type: 'json' };
import { TAU, type Reader } from './params.ts';
import { CENTER, around, createPen, joined, polar, type Pen, type Point, type Segment } from './shapes.ts';
import { crest } from './crest.ts';

const C = DATA.frame, MIDDLE: Point = [CENTER, CENTER];

interface Traits {
  /** 3〜8。腕や頂点の数 */
  n: number;
  turn: number;
  /** 一番遠くまで届く距離 */
  reach: number;
  /** 0〜1。細部 */
  a: number;
  b: number;
}
type Draw = (pen: Pen, r: Reader, k: Traits) => void;
const each = <T>(n: number, turn: number, make: (t: number, i: number) => T[]): T[] => Array.from({ length: n }, (_, i) => make(turn + (i / n) * TAU, i)).flat();

/** 交差する大きな多角形 */
const crossed: Draw = (pen, _, { n, turn, reach, a }) => {
  const sides = 3 + (n % 3), count = a > 0.5 ? 3 : 2;
  for (let i = 0; i < count; i++) pen.polygon(around(reach, sides, turn + (i / count) * (TAU / sides)), 'main', i ? 1 : 1.6);
};
/** 中心から伸びる槍。長短が交互 */
const lances: Draw = (pen, _, { n, turn, reach, a, b }) => pen.path(each(n * 2, turn, (t, i): Segment[] => {
  const far = i % 2 ? reach * (0.5 + a * 0.3) : reach, wide = (0.05 + b * 0.1) * (i % 2 ? 1.2 : 1);
  return [...joined([polar(34, t), polar(far * 0.62, t - wide), polar(far, t), polar(far * 0.62, t + wide)]), ['Z']];
}), 'main', 1.3);
/** 紋を抱いた小さな陣が、離れて浮かぶ */
const islands: Draw = (pen, r, { n, turn, reach, a }) => {
  const count = 3 + (n % 4), size = Math.min(40 - count * 2.5, 26 + a * 14), at = reach - size, k = size / 62;
  const inner = createPen();
  crest(inner, r);
  pen.polygon(around(at, count, turn), 'main', 1);
  for (const [x, y] of around(at, count, turn)) {
    pen.circle([x, y], size, 'main', 1.5, { fill: 'bg' });
    const move = ([px, py]: Point): Point => [x + (px - CENTER) * k, y + (py - CENTER) * k];
    for (const s of inner.shapes) {
      if (s.type === 'path') pen.path(s.segments.map(([c, ...points]) => [c, ...points.map(move)] as Segment), 'sub', 0.8);
      else if (s.type === 'polygon') pen.polygon(s.points.map(move), 'sub', 0.8);
      else if (s.type === 'circle') { if (s.stroke) pen.circle(move(s.center), s.r * k, 'sub', 0.8); else pen.dot(move(s.center), s.r * k, 'sub'); }
    }
  }
};
/** 回路。放射と円弧を直角につないだ線 */
const circuit: Draw = (pen, r, { n, turn, reach, a, b }) => {
  const near = reach * (0.42 + a * 0.12), far = reach * (0.7 + b * 0.12), side = r.z(C.side) > 0 ? 1 : -1;
  const arc = (radius: number, from: number, to: number) => Array.from({ length: 9 }, (_, i) => polar(radius, from + ((to - from) * i) / 8));
  const wire = (way: number, half: number) => (t: number): Segment[] => {
    const u = t + way * half;
    return joined([polar(30, t), ...arc(near, t, u), ...arc(far, u, t + way * half * 0.35), polar(reach - 6, t + way * half * 0.35)]);
  };
  const half = (TAU / n) * (0.3 + a * 0.15);
  pen.path(each(n, turn, wire(side, half)), 'main', 1.5);
  if (b > 0.4) pen.path(each(n, turn, wire(-side, half)), 'main', 1);
  for (const at of around(reach - 6, n, turn + side * half * 0.35)) pen.circle(at, 6, 'main', 1.2, { fill: 'bg' });
};
/** 渦を巻いて広がる腕 */
const whirl: Draw = (pen, r, { n, turn, reach, a }) => {
  const twist = (0.7 + a * 1.6) * (r.z(C.side) > 0 ? 1 : -1);
  for (const lag of [0, 0.16]) pen.path(each(n, turn + lag, (t) => joined(Array.from({ length: 25 }, (_, i) => polar(30 + (reach - 30) * (i / 24), t + twist * (i / 24) ** 0.8 - lag * (i / 24))))), 'main', lag ? 0.8 : 1.6);
};
/** 決まった角度で枝分かれし、先が端子で終わる */
const branches: Draw = (pen, _, { n, turn, reach, a, b }) => {
  const widths: Segment[][] = [[], [], []], split = Math.PI / (a > 0.66 ? 3 : a > 0.33 ? 4 : 6), count = Math.min(n, 6);
  const grow = (at: Point, dir: number, length: number, depth: number) => {
    const to: Point = [at[0] + length * Math.sin(dir), at[1] - length * Math.cos(dir)];
    widths[depth]!.push(...joined([at, to]));
    if (depth < 2) for (const side of b > 0.5 ? [-1, 0, 1] : [-1, 1]) grow(to, dir + side * split, length * 0.72, depth + 1);
  };
  const trunk = (reach - 30) / 2.24;
  for (let i = 0; i < count; i++) { const t = turn + (i / count) * TAU; grow(polar(30, t), t, trunk, 0); }
  widths.forEach((s, i) => pen.path(s, 'main', 1.7 - i * 0.35));
  for (const s of widths[2]!) if (s[0] === 'L') pen.circle(s[1], 3, 'main', 1, { fill: 'bg' });
};
/** 中心を貫く細長い枠 */
const beams: Draw = (pen, _, { n, turn, reach, a, b }) => {
  const count = 2 + (n % 3), half = 12 + a * 26;
  for (let i = 0; i < count; i++) {
    const t = turn + (i / count) * Math.PI, c = Math.cos(t), s = Math.sin(t);
    const box = (w: number, h: number): Point[] => ([[-w, -h], [0, -h - (b > 0.5 ? w * 0.7 : 0)], [w, -h], [w, h], [0, h + (b > 0.5 ? w * 0.7 : 0)], [-w, h]] as Point[]).map(([x, y]) => [CENTER + x * c - y * s, CENTER + x * s + y * c]);
    const tall = Math.sqrt(reach ** 2 - half ** 2) - (b > 0.5 ? half * 0.6 : 0);
    pen.polygon(box(half, tall), 'main', 1.5);
    pen.polygon(box(half * 0.6, tall - 8), 'main', 0.7);
  }
};
/** 重なり合う円 */
const eclipse: Draw = (pen, _, { n, turn, reach, a }) => {
  const size = reach * (0.42 + a * 0.16);
  for (const at of around(reach - size, n, turn)) pen.circle(at, size, 'main', 1.2);
};
/** 外を向いて散る三日月 */
const moons: Draw = (pen, _, { n, turn, reach, a, b }) => {
  const count = 3 + (n % 4), size = (reach * (0.75 + a * 0.35)) / count, bite = 0.25 + b * 0.5;
  pen.path(each(count, turn, (t): Segment[] => {
    const at = polar(reach - size, t), side = (x: number, y: number): Point => [at[0] + size * (x * Math.cos(t) + y * Math.sin(t)), at[1] + size * (x * Math.sin(t) - y * Math.cos(t))];
    return [['M', side(-1, 0.7)], ['Q', side(-0.95, -0.9), side(0, -0.95)], ['Q', side(0.95, -0.9), side(1, 0.7)], ['Q', side(0.6, -bite), side(0, -bite)], ['Q', side(-0.6, -bite), side(-1, 0.7)], ['Z']];
  }), 'main', 1.5);
  pen.path(each(count, turn, (t) => joined([polar(30, t), polar(reach - size * 1.3, t)])), 'main', 0.9);
};
/** 左右対称の翼。羽は細長い板 */
const wings: Draw = (pen, _, { n, reach, a, b }) => {
  const count = n + 3, open = 1.5 + a * 0.9, segments: Segment[] = [];
  for (const side of [-1, 1]) for (let i = 0; i < count; i++) {
    const e = i / (count - 1), t = side * (0.35 + open * e), far = reach * (1 - 0.4 * e * e);
segments.push(...joined([polar(24, side * (1.2 + e)), polar(far * 0.8, t + side * (0.05 + b * 0.08)), polar(far, t), polar(far * 0.8, t - side * 0.03)]), ['Z']);
  }
  pen.path(segments, 'main', 1.2);
  pen.path(joined([polar(reach * 0.9, 0), polar(reach, Math.PI)]), 'main', 1.6);
};
/** ねじれながら縮む多角形 */
const vault: Draw = (pen, _, { n, turn, reach, a, b }) => {
  const sides = 3 + (n % 4), layers = 4 + Math.round(a * 4), shrink = 0.8 + b * 0.08;
  for (let i = 0; i < layers; i++) pen.polygon(around(reach * shrink ** i, sides, turn + i * (0.08 + 0.18 * a)), 'main', i ? 0.8 : 1.6);
};
/** 星座。星の場所を次元の値で直接決めるので、対称にならない */
const stars: Draw = (pen, r, { n, turn, reach }) => {
  const count = n + 5;
  const points = Array.from({ length: count }, (_, i): Point => {
    const t = turn + ((i + 0.8 * (r.uni(C.stars + i * 2) - 0.5)) / count) * TAU;
    return polar(i ? reach * (0.42 + 0.56 * r.uni(C.stars + i * 2 + 1)) : reach, t);
  });
  pen.path([...joined(points), ['Z']], 'main', 1.2);
  pen.path(points.flatMap((p, i) => (r.z(C.links + i) > 0 ? joined([p, points[(i + 2 + (i % 3)) % count]!]) : [])), 'main', 0.8);
  points.forEach((p, i) => {
    const size = 2.5 + 4 * r.uni(C.links + i), tip = (x: number, y: number): Point => [p[0] + x * size, p[1] + y * size];
    pen.polygon([tip(0, -1.6), tip(0.35, -0.35), tip(1.6, 0), tip(0.35, 0.35), tip(0, 1.6), tip(-0.35, 0.35), tip(-1.6, 0), tip(-0.35, -0.35)], 'sub', 0.6, { fill: 'sub' });
  });
};

/** 並びは data/circle.json の frame.names と同じ */
const FRAMES: Draw[] = [crossed, lances, islands, circuit, whirl, branches, beams, eclipse, moons, wings, vault, stars];
export const frameKind = (r: Reader) => r.pick(C.kind);

export function frame(pen: Pen, r: Reader) {
  const n = r.pick(C.lobes);
  FRAMES[frameKind(r)]!(pen, r, { n, turn: ((r.uni(C.turn) - 0.5) * TAU) / n, reach: 150 + 15 * r.uni(C.reach), a: r.uni(C.a), b: r.uni(C.b) });
}
