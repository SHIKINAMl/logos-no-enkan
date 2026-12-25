// 陣の名：関係の並び方で形を決め、呪文の前半と後半の意味に近い漢字の言葉を入れる。
// 形の文は data/titles.json、使える言葉と「ありふれ度」は data/title_words.json（tools/make_title_words.mjs で作る）
import TITLES from '../data/titles.json' with { type: 'json' };
import POOL from '../data/title_words.json' with { type: 'json' };
import { normalize, sum, type Vector, type Words } from './words.ts';
import type { Kind } from './spell.ts';

export type Form = keyof typeof TITLES.forms;

/**
 * 関係の並びから、名前の形を決める。closed は、結びの言葉がはじめの言葉とも共鳴し、輪が閉じているか。
 * 半分以上の辺が無関係なら、名もなき呪文になる
 */
export function formOf(kinds: Kind[], closed: boolean): Form {
  const related = kinds.filter((k) => k !== 'unrelated');
  if (related.length * 2 <= kinds.length) return 'unrelated';
  const turns = related.slice(1).filter((k, i) => k !== related[i]).length;
  if (turns > 1) return 'mixed';
  if (turns === 1) return related[0] === 'resonance' ? 'falling' : 'rising';
  return related[0] === 'repulsion' ? 'repulsion' : closed ? 'closed' : 'resonance';
}

/**
 * v に一番近い言葉。どんな呪文にも近い「ありふれた」言葉は割り引き、同じ名前ばかりになるのを防ぐ。
 * avoid と同じ字を含む言葉は選ばない
 */
function pick(words: Words, pool: { index: number[]; common: number[] }, v: Vector, tilt: number, avoid: string[]): string {
  const used = new Set(avoid.join('')), { q, dim, norms, magic, list } = words;
  const target = v.map((x, j) => x + tilt * magic[j]!);
  let best = -1, top = -Infinity;
  pool.index.forEach((index, i) => {
    let c = 0;
    for (let j = 0; j < dim; j++) c += target[j]! * q[index * dim + j]!;
    c = c / norms[index]! - pool.common[i]! / 1000;
    if (c > top && ![...list[index]!].some((x) => used.has(x))) { best = index; top = c; }
  });
  if (best < 0) throw new Error('名前に使える言葉が残っていない');
  return list[best]!;
}
/** 向き。打ち消し合ったときは、最後の言葉の向きにする */
const toward = (vectors: Vector[]): Vector => normalize(sum(vectors)) ?? vectors.at(-1)!;

/** 陣の名。A は呪文の前半、B は後半の意味から選ぶ */
export function titleOf(words: Words, names: string[], vectors: Vector[], kinds: Kind[], closed: boolean): string {
  const { forms, magicTilt } = TITLES, half = Math.max(1, vectors.length >> 1);
  const second = pick(words, POOL.kanji, toward(vectors.length > 1 ? vectors.slice(half) : vectors), magicTilt, names);
  if (!kinds.length) return second;
  const form = forms[formOf(kinds, closed)];
  const first = form.includes('{A}') ? pick(words, POOL.kanji, toward(vectors.slice(0, half)), magicTilt, [...names, second, form]) : '';
  return form.replace('{A}', first).replace('{B}', second);
}
