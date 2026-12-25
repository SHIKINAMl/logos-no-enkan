// 言葉ごとの固有の印。全次元を固定の符号で足し合わせた値から、線を5〜6本選ぶ
import { TAU, type Reader, type Choice } from './params.ts';
import { polar, type Pen, type Point, type Segment } from './shapes.ts';
import type { Vector } from '../core/words.ts';

/** k 番目の足し合わせで、次元 j に掛ける符号 */
export const signOf = (k: number, j: number) => ((Math.imul(k * 7919 + j * 104729 + 13, 2654435761) >>> 15) & 1 ? 1 : -1);

function mix(v: Vector, k: number): number {
  let s = 0;
  for (let j = 0; j < v.length; j++) s += v[j]! * signOf(k, j);
  return s;
}

/** 印に使える線。横2×縦3の格子の、縦、横、斜め */
const STROKES: [number, number, number, number][] = [];
for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) STROKES.push([c - 1, r - 1, c, r - 1], [r - 1, c - 1, r - 1, c]);
for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) STROKES.push([c - 1, r - 1, c, r], [c, r - 1, c - 1, r]);

/** 印を1つ作る。height は文字の高さの半分、turn は傾き */
export function rune(v: Vector, [x, y]: Point, height: number, turn: number): Segment[] {
  const chosen = STROKES.map((line, k) => ({ line, k, score: mix(v, k) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, mix(v, 40) > 0 ? 6 : 5);
  const cos = Math.cos(turn), sin = Math.sin(turn), w = height * 0.62;
  const place = (a: number, b: number): Point => [x + a * w * cos - b * height * sin, y + a * w * sin + b * height * cos];
  return chosen.flatMap(({ line: [x0, y0, x1, y1], k }): Segment[] => {
    const bend = mix(v, 50 + k) * 0.9;
    const middle = place((x0 + x1) / 2 - (y1 - y0) * bend * 0.5, (y0 + y1) / 2 + (x1 - x0) * bend * 0.5);
    return [['M', place(x0, y0)], ['Q', middle, place(x1, y1)]];
  });
}

/** 外周の文字。言葉の印を順に、円に沿って並べる */
export function runeRing(pen: Pen, vectors: Vector[], total: Reader, count: Choice, radius: number) {
  const { dim, min, count: choices } = count;
  const wanted = min + total.pick({ dim, min: 0, count: choices }) * 2;
  const n = Math.ceil(wanted / vectors.length) * vectors.length;
  const segments = Array.from({ length: n }, (_, i) => {
    const t = (i / n) * TAU;
    return rune(vectors[i % vectors.length]!, polar(radius, t), 8.5, t);
  }).flat();
  pen.path(segments, 'sub', 1.4, { round: true });
}
