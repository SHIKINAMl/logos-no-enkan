// 単語ベクトルの読み込みと近傍検索
import RULES from '../data/rules.json' with { type: 'json' };
import HIDDEN from '../data/hidden_words.json' with { type: 'json' };

/** ゲームに出さない言葉の番号。tools/make_hidden_words.mjs で作る */
const hidden = new Set<number>(HIDDEN);
export const isHidden = (index: number) => hidden.has(index);

export type Vector = Float32Array;
export type VocabFile = { words: string; dim: number; vec: string }[];
export type PowerFile = { pow: number[] }[];

export interface Words {
  list: string[];
  index: Map<string, number>;
  dim: number;
  q: Int8Array;
  norms: Float32Array;
  /** 次元ごとの標準偏差。魔法陣で、値の大きさをそろえるのに使う */
  spread: Float32Array;
  power: number[];
  /** 魔法の向き。rules.json の magic.words の和を、長さ1にしたもの */
  magic: Vector;
}

/** vocab.json と power.json の中身から辞書を作る */
export function createWords(vocab: VocabFile, power: PowerFile): Words {
  const { words: text, dim, vec } = vocab[0]!;
  const list = text.split(' ');
  const bytes = atob(vec);
  const q = new Int8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) q[i] = bytes.charCodeAt(i);
  const norms = new Float32Array(list.length);
  const spread = new Float32Array(dim);
  for (let i = 0; i < list.length; i++) {
    let s = 0;
    for (let j = 0; j < dim; j++) s += q[i * dim + j]! ** 2;
    norms[i] = Math.sqrt(s);
    for (let j = 0; j < dim; j++) spread[j]! += (q[i * dim + j]! / norms[i]!) ** 2;
  }
  for (let j = 0; j < dim; j++) spread[j] = Math.sqrt(spread[j]! / list.length);
  const index = new Map(list.map((w, i) => [w, i]));
  const words: Words = { list, index, dim, q, norms, spread, power: power[0]!.pow, magic: new Float32Array(dim) };
  words.magic = normalize(sum(RULES.magic.words.map((w) => vectorOf(words, w))))!;
  return words;
}

/** 単語の単位ベクトル */
export function vectorOf(words: Words, word: string): Vector {
  const i = words.index.get(word);
  if (i === undefined) throw new Error(`語彙にない言葉: ${word}`);
  const v = new Float32Array(words.dim);
  for (let j = 0; j < words.dim; j++) v[j] = words.q[i * words.dim + j]! / words.norms[i]!;
  return v;
}

export function powerOf(words: Words, word: string): number {
  const i = words.index.get(word);
  if (i === undefined) throw new Error(`語彙にない言葉: ${word}`);
  return words.power[i]!;
}

export function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let j = 0; j < a.length; j++) s += a[j]! * b[j]!;
  return s;
}

/** 長さを1にする。打ち消し合ってゼロになったときは null */
export function normalize(a: ArrayLike<number>): Vector | null {
  const l = Math.sqrt(dot(a, a));
  return l < 1e-6 ? null : Float32Array.from(a, (x) => x / l);
}

/** ベクトルの和（長さはそろえない） */
export function sum(vectors: Vector[]): Vector {
  const total = new Float32Array(vectors[0]!.length);
  for (const v of vectors) for (let j = 0; j < total.length; j++) total[j]! += v[j]!;
  return total;
}

/** v に近い言葉を、近い順に count 個。accept(番号) で除外できる。ゲームに出さない言葉は、いつも除く */
export function nearestMany(words: Words, v: ArrayLike<number>, count: number, accept: (index: number) => boolean): string[] {
  const scored: [score: number, index: number][] = [];
  for (let i = 0; i < words.list.length; i++) {
    if (hidden.has(i) || !accept(i)) continue;
    let c = 0;
    for (let j = 0; j < words.dim; j++) c += v[j]! * words.q[i * words.dim + j]!;
    scored.push([c / words.norms[i]!, i]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, count).map(([, i]) => words.list[i]!);
}
