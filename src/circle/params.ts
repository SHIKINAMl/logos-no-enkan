// 単語ベクトルから、陣を描くための値を取り出す
import DATA from '../data/circle.json' with { type: 'json' };
import type { Vector } from '../core/words.ts';

export const TAU = Math.PI * 2;
/** dim 番目の次元の値から、min から始まる count 通りの整数を選ぶ */
export interface Choice { dim: number; min: number; count: number }
export interface Hsl { h: number; s: number; l: number }
export interface Palette { main: Hsl; sub: Hsl }

export interface Reader {
  v: Vector;
  /** 標準偏差でそろえた値 */
  z(dim: number): number;
  /** 0〜1に収めた値 */
  uni(dim: number): number;
  pick(choice: Choice): number;
}

export function createReader(v: Vector, spread: ArrayLike<number>): Reader {
  const z = (dim: number) => v[dim]! / spread[dim]!;
  const uni = (dim: number) => 1 / (1 + Math.exp((-1.7 * v[dim]!) / spread[dim]!));
  return { v, z, uni, pick: ({ dim, min, count }) => min + Math.min(count - 1, Math.floor(uni(dim) * count)) };
}

/** count 個の候補に、決まった数ずつ次元を割り当て、その和が一番大きいものを選ぶ。1つの次元の偏りに引きずられにくい */
export interface Taste { from: number; each: number }
export function favorite(r: Reader, { from, each }: Taste, count: number): number {
  const score = (k: number) => Array.from({ length: each }, (_, i) => r.z(from + k * each + i)).reduce((s, x) => s + x, 0);
  return Array.from({ length: count }, (_, k) => k).reduce((best, k) => (score(k) > score(best) ? k : best), 0);
}
/** 外形の番号（0〜15） */
export const outlineKind = (r: Reader) => favorite(r, DATA.outline.taste, DATA.outline.names.length);

export function paletteOf(r: Reader): Palette {
  const { hue, main, sub, subShift } = DATA.palette;
  const h = Math.round((Math.atan2(r.v[hue[1]!]!, r.v[hue[0]!]!) / TAU + 1) * 360) % 360;
  return { main: { h, ...main }, sub: { h: (h + subShift.min + r.uni(subShift.dim) * subShift.range) % 360, ...sub } };
}
