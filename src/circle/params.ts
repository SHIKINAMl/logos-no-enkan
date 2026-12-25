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

/** 外形の番号（0〜15）。4つの次元の符号で決まる */
export const outlineKind = (r: Reader) => DATA.outline.signs.reduce((n, dim, i) => n + (r.v[dim]! > 0 ? 1 << i : 0), 0);

export function paletteOf(r: Reader): Palette {
  const { hue, main, sub, subShift } = DATA.palette;
  const h = Math.round((Math.atan2(r.v[hue[1]!]!, r.v[hue[0]!]!) / TAU + 1) * 360) % 360;
  return { main: { h, ...main }, sub: { h: (h + subShift.min + r.uni(subShift.dim) * subShift.range) % 360, ...sub } };
}
