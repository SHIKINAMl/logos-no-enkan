// 陣の内側の部品：星形の編み目と、頂点の飾り
import DATA from '../data/circle.json' with { type: 'json' };
import { TAU, type Reader } from './params.ts';
import { CENTER, around, joined, polar, type Pen, type Point } from './shapes.ts';

const C = DATA.solo;
const R = 93;
const MIDDLE: Point = [CENTER, CENTER];

const frame = (r: Reader) => {
  const n = r.pick(DATA.solo.corners);
  return { n, turn: ((r.uni(DATA.solo.turn) - 0.5) * TAU) / n };
};

/** 頂点を skip 個おきに結ぶ編み目 */
export function lattice(pen: Pen, r: Reader) {
  const { n, turn } = frame(r), most = Math.floor((n - 1) / 2);
  const skip = r.pick({ dim: C.skip, min: 1, count: most }), bend = Math.tanh(r.z(C.bend) / 1.6) * 0.55;
  const lace = (step: number, radius: number, width: number, pull: number) => {
    const points = around(radius, n, turn);
    pen.path(points.flatMap((a, i) => {
      const b = points[(i + step) % n]!, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      return [['M', a], ['Q', [x + (CENTER - x) * pull, y + (CENTER - y) * pull], b]];
    }), 'ink', width);
  };
  lace(skip, R, 1.4, bend);
  for (let s = 1; s <= Math.floor(n / 2); s++) if (s !== skip && r.z(C.extraLaces + s) > 0.45) lace(s, R, 0.6, -bend * 0.6);
  if (r.z(C.innerLace) > 0) lace(r.pick({ dim: C.innerSkip, min: 1, count: most }), R * (0.45 + 0.3 * r.uni(C.innerSize)), 0.8, bend * 0.5);
  if (r.z(C.spokes) > 0.6) pen.path(around(R, n, turn).flatMap((p) => joined([MIDDLE, p])), 'ink', 0.5);
  if (r.z(C.polygon) > 0) pen.polygon(around(R, n, turn + Math.PI / n), 'ink', 0.6);
  if (r.z(C.ring) > 0) pen.circle(MIDDLE, R, 'ink', 0.7);
}

/** 編み目の頂点に付く飾り10種類。base は、編み目を作った言葉 */
export function marks(pen: Pen, r: Reader, base = r, grow = 1) {
  const { n, turn } = frame(base), kind = r.pick(C.mark), size = (7 + r.uni(C.markSize) * 5) * grow;
  const disc = (at: Point, radius: number, fill: 'bg' | 'sub' = 'bg', width = 1.5) => pen.circle(at, radius, 'sub', width, { fill });
  around(R, n, turn).forEach((at, i) => {
    const [x, y] = at, t = (i / n) * TAU + turn;
    /** sides 角形。dent を渡すと、間の点を引っ込めて星形にする */
    const polygon = (sides: number, radius: number, dent?: number) => {
      const count = dent ? sides * 2 : sides;
      pen.polygon(Array.from({ length: count }, (_, j): Point => {
        const e = (j / count) * TAU + t, q = dent && j % 2 ? radius * dent : radius;
        return [x + q * Math.sin(e), y - q * Math.cos(e)];
      }), 'sub', 1.5, { fill: 'bg' });
    };
    if (kind === 0) disc(at, size);
    if (kind === 1) polygon(4, size);
    if (kind === 2) { disc(at, size); disc(at, size * 0.35, 'sub'); }
    if (kind === 3) polygon(3, size * 1.15);
    if (kind === 4) pen.path([-0.13, 0, 0.13].flatMap((e) => joined([polar(R - 13 * grow, t + e), polar(R + 8 * grow, t + e)])), 'sub', 1.7);
    if (kind === 5) {
      disc(at, size * 0.8);
      pen.path([...joined([[x - size * 1.4, y], [x + size * 1.4, y]]), ...joined([[x, y - size * 1.4], [x, y + size * 1.4]])], 'sub', 1.3);
    }
    if (kind === 6) polygon(r.pick(C.markSides), size * 1.2, 0.45);
    if (kind === 7) { disc(at, size); disc(polar(R + size * 0.45, t), size * 0.75, 'bg', 1); }
    if (kind === 8) { polygon(6, size * 1.1); polygon(3, size * 0.7); }
    if (kind === 9) for (const e of [-1, 0, 1]) pen.dot(polar(R + (e ? 0 : 5), t + e * 0.09), size * 0.36, 'sub');
  });
}
